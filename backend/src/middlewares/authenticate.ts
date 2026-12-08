import { verify } from 'jsonwebtoken'
import type { RequestHandler } from 'express'
import { AuthSessionModel } from '../models/auth-session.model'
import { CampusModel } from '../models/campus.model'
import { UserModel, type UserRole } from '../modules/users/user.model'
import { config } from '../config/env'
import { HttpError } from '../utils/http-error'

interface TokenClaims {
  sub: string
  campusId: string
  sessionId: string
  tokenType: 'access' | 'refresh'
}

function readClaims(token: string, tokenType: TokenClaims['tokenType']): TokenClaims {
  const claims = verify(
    token,
    tokenType === 'access' ? config.jwtAccessSecret : config.jwtRefreshSecret,
  )
  if (
    typeof claims === 'string' ||
    claims.tokenType !== tokenType ||
    typeof claims.sub !== 'string' ||
    typeof claims.campusId !== 'string' ||
    typeof claims.sessionId !== 'string'
  ) {
    throw new HttpError(401, 'INVALID_TOKEN', 'Authentication is required')
  }
  return claims as TokenClaims
}

export async function resolveRefreshClaims(token: string): Promise<TokenClaims> {
  return readClaims(token, 'refresh')
}

export const authenticate: RequestHandler = async (request, _response, next) => {
  const token = request.cookies?.cs_access
  if (typeof token !== 'string') {
    next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'))
    return
  }

  let claims: TokenClaims
  try {
    claims = readClaims(token, 'access')
  } catch {
    next(new HttpError(401, 'INVALID_TOKEN', 'Authentication is required'))
    return
  }

  const [session, user, campus] = await Promise.all([
    AuthSessionModel.findOne({
      _id: claims.sessionId,
      userId: claims.sub,
      campusId: claims.campusId,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).lean(),
    UserModel.findOne({ _id: claims.sub, campusId: claims.campusId }).lean(),
    CampusModel.findOne({ _id: claims.campusId, isActive: true }).select('_id').lean(),
  ])
  if (!session || !user || !campus) {
    next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'))
    return
  }
  if (user.status !== 'ACTIVE') {
    next(new HttpError(403, 'ACCOUNT_INACTIVE', 'This account cannot access the platform'))
    return
  }

  request.auth = {
    userId: user._id.toString(),
    campusId: campus._id.toString(),
    role: user.role as UserRole,
    departmentIds: user.role === 'ADMIN'
      ? []
      : (user.role === 'FACULTY'
        ? user.authorizedDepartmentIds.map(String)
        : user.departmentId ? [user.departmentId.toString()] : []),
    permissions: user.permissions,
    sessionId: session._id.toString(),
  }
  next()
}

export function requireRoles(...roles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'))
      return
    }
    if (!roles.includes(request.auth.role)) {
      next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action'))
      return
    }
    next()
  }
}

export function requirePermission(permission: string): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'))
      return
    }
    if (request.auth.role !== 'ADMIN' && !request.auth.permissions.includes(permission)) {
      next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action'))
      return
    }
    next()
  }
}

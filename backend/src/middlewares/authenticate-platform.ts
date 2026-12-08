import { verify } from 'jsonwebtoken'
import type { RequestHandler } from 'express'
import { Types } from 'mongoose'
import { PlatformAdminModel } from '../models/platform-admin.model'
import { PlatformAdminSessionModel } from '../models/platform-admin-session.model'
import { config } from '../config/env'
import { HttpError } from '../utils/http-error'

interface PlatformTokenClaims {
  sub: string
  sessionId: string
  tokenType: 'platform_access' | 'platform_refresh'
}

function readPlatformClaims(token: string, tokenType: PlatformTokenClaims['tokenType']): PlatformTokenClaims {
  const claims = verify(
    token,
    tokenType === 'platform_access' ? config.jwtAccessSecret : config.jwtRefreshSecret,
  )
  if (
    typeof claims === 'string' ||
    claims.tokenType !== tokenType ||
    typeof claims.sub !== 'string' ||
    !Types.ObjectId.isValid(claims.sub) ||
    typeof claims.sessionId !== 'string' ||
    !Types.ObjectId.isValid(claims.sessionId)
  ) {
    throw new HttpError(401, 'INVALID_PLATFORM_TOKEN', 'Platform authentication is required')
  }
  return claims as PlatformTokenClaims
}

export function resolvePlatformRefreshClaims(token: string): PlatformTokenClaims {
  return readPlatformClaims(token, 'platform_refresh')
}

export const authenticatePlatform: RequestHandler = async (request, _response, next) => {
  const token = request.cookies?.cs_platform_access
  if (typeof token !== 'string') {
    next(new HttpError(401, 'PLATFORM_UNAUTHENTICATED', 'Platform authentication is required'))
    return
  }

  let claims: PlatformTokenClaims
  try {
    claims = readPlatformClaims(token, 'platform_access')
  } catch {
    next(new HttpError(401, 'INVALID_PLATFORM_TOKEN', 'Platform authentication is required'))
    return
  }

  const [session, platformAdmin] = await Promise.all([
    PlatformAdminSessionModel.findOne({
      _id: claims.sessionId,
      platformAdminId: claims.sub,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).select('_id').lean(),
    PlatformAdminModel.findOne({ _id: claims.sub, isActive: true }).select('_id').lean(),
  ])
  if (!session || !platformAdmin) {
    next(new HttpError(401, 'PLATFORM_UNAUTHENTICATED', 'Platform authentication is required'))
    return
  }

  request.platformAuth = {
    platformAdminId: platformAdmin._id.toString(),
    sessionId: session._id.toString(),
  }
  next()
}


import { createHash, randomUUID } from 'node:crypto'
import { compare, hash } from 'bcryptjs'
import { Router, type Response } from 'express'
import { sign } from 'jsonwebtoken'
import { Types } from 'mongoose'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { config } from '../../config/env'
import { AuthSessionModel } from '../../models/auth-session.model'
import { AuditLogModel } from '../../models/audit-log.model'
import { CampusModel } from '../../models/campus.model'
import { DepartmentModel } from '../../models/department.model'
import { FacultyInvitationModel } from '../../models/faculty-invitation.model'
import { authenticate, resolveRefreshClaims } from '../../middlewares/authenticate'
import { validate } from '../../middlewares/validate'
import { UserModel, type UserRole } from '../users/user.model'
import { HttpError } from '../../utils/http-error'
import { createSessionId } from './session-id'

export const authRouter = Router()

const accessCookie = 'cs_access'
const refreshCookie = 'cs_refresh'

const accessLifetimeMs = 15 * 60 * 1000
const refreshLifetimeMs = 7 * 24 * 60 * 60 * 1000

// Cross-origin authentication cookie configuration

const cookieBase = {
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: config.nodeEnv === 'production' ? 'none' as const : 'lax' as const,
}


const registerSchema = z.object({
  campusId: z.string().regex(/^[a-f\d]{24}$/i),
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().max(254).toLowerCase(),
  registerNumber: z.string().trim().min(1).max(50).toUpperCase(),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i),
  academicYear: z.number().int().min(1).max(10),
  password: z.string().min(12).max(128),
})

const loginSchema = z.object({
  campusSlug: z.string().trim().min(1).max(80).toLowerCase(),
  email: z.email().trim().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
})

const invitationSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128),
})

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
})

const preferencesSchema = z.object({
  bookingUpdates: z.boolean(),
  reservationReminders: z.boolean(),
  campusAnnouncements: z.boolean(),
  emailNotifications: z.boolean(),
  weeklyDigest: z.boolean(),
})

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
}).refine((value) => value.currentPassword !== value.newPassword, {
  message: 'Choose a new password different from your current password',
  path: ['newPassword'],
})

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function safeUser(user: {
  _id: unknown
  campusId: unknown
  name: string
  email: string
  role: UserRole
  departmentId?: unknown
  authorizedDepartmentIds: unknown[]
  permissions: string[]
}, campus: {
  _id: unknown
  name: string
  slug: string
}) {
  const department =
    user.departmentId &&
    typeof user.departmentId === 'object' &&
    'name' in user.departmentId
      ? user.departmentId as { _id: unknown; name: string; code: string }
      : null

  return {
    id: String(user._id),
    campus: {
      id: String(campus._id),
      name: campus.name,
      slug: campus.slug,
    },
    name: user.name,
    email: user.email,
    role: user.role.toLowerCase(),
    departmentId: department
      ? String(department._id)
      : user.departmentId
        ? String(user.departmentId)
        : null,
    department: department
      ? { name: department.name, code: department.code }
      : null,
    authorizedDepartmentIds: user.authorizedDepartmentIds.map(String),
    permissions: user.permissions,
  }
}

function setAuthCookies(
  response: Response,
  accessToken: string,
  refreshToken: string,
): void {
  response.cookie(accessCookie, accessToken, {
    ...cookieBase,
    path: '/api',
    maxAge: accessLifetimeMs,
  })

  response.cookie(refreshCookie, refreshToken, {
    ...cookieBase,
    path: '/api/auth/refresh',
    maxAge: refreshLifetimeMs,
  })
}

function clearAuthCookies(response: Response): void {
  response.clearCookie(accessCookie, {
    ...cookieBase,
    path: '/api',
  })

  response.clearCookie(refreshCookie, {
    ...cookieBase,
    path: '/api/auth/refresh',
  })
}

async function issueSession(
  user: {
    _id: Types.ObjectId
    campusId: Types.ObjectId
  },
  sessionId: string,
) {
  const claims = {
    sub: user._id.toString(),
    campusId: user.campusId.toString(),
    sessionId,
  }

  const accessToken = sign(
    { ...claims, tokenType: 'access' },
    config.jwtAccessSecret,
    { expiresIn: '15m' },
  )

  const refreshToken = sign(
    {
      ...claims,
      tokenType: 'refresh',
      tokenId: randomUUID(),
    },
    config.jwtRefreshSecret,
    { expiresIn: '7d' },
  )

  await AuthSessionModel.create({
    _id: sessionId,
    userId: new Types.ObjectId(user._id.toString()),
    campusId: new Types.ObjectId(user.campusId.toString()),
    refreshTokenHash: tokenHash(refreshToken),
    expiresAt: new Date(Date.now() + refreshLifetimeMs),
  })

  return { accessToken, refreshToken }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'LOGIN_RATE_LIMITED',
      message: 'Too many sign-in attempts. Try again later.',
    },
  },
})

const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'REGISTRATION_RATE_LIMITED',
      message: 'Too many registration attempts. Try again later.',
    },
  },
})

// STUDENT REGISTRATION
authRouter.post(
  '/register',
  registrationLimiter,
  validate({ body: registerSchema }),
  async (request, response) => {
    const input = registerSchema.parse(request.body)

    const campus = await CampusModel.findOne({
      _id: input.campusId,
      isActive: true,
      registrationOpen: true,
    }).lean()

    if (!campus) {
      throw new HttpError(
        404,
        'CAMPUS_UNAVAILABLE',
        'This campus is not accepting registrations',
      )
    }

    const emailDomain = input.email.slice(
      input.email.lastIndexOf('@') + 1,
    )

    if (!campus.allowedEmailDomains.length) {
      throw new HttpError(
        503,
        'REGISTRATION_POLICY_UNCONFIGURED',
        'Campus registration is not configured. Contact a campus administrator.',
      )
    }

    if (!campus.allowedEmailDomains.includes(emailDomain)) {
      throw new HttpError(
        422,
        'INSTITUTIONAL_EMAIL_REQUIRED',
        'Use an email domain authorized by your campus',
      )
    }

    const department = await DepartmentModel.findOne({
      _id: input.departmentId,
      campusId: campus._id,
      isActive: true,
    }).select('_id').lean()

    if (!department) {
      throw new HttpError(
        422,
        'INVALID_DEPARTMENT',
        'Choose an active department at this campus',
      )
    }

    const passwordHash = await hash(input.password, 12)

    const user = await UserModel.create({
      campusId: campus._id,
      name: input.name,
      email: input.email,
      registerNumber: input.registerNumber,
      passwordHash,
      role: 'STUDENT',
      status: 'PENDING',
      departmentId: department._id,
      academicYear: input.academicYear,
      authorizedDepartmentIds: [],
      permissions: [],
    })

    await AuditLogModel.create({
      campusId: campus._id,
      actorId: user._id,
      action: 'STUDENT_REGISTRATION_SUBMITTED',
      targetType: 'User',
      targetId: user._id.toString(),
      metadata: {},
    })

    response.status(201).json({
      data: {
        id: user._id,
        status: user.status,
        message:
          'Your request was submitted and is waiting for department approval.',
      },
    })
  },
)

// LOGIN
authRouter.post(
  '/login',
  loginLimiter,
  validate({ body: loginSchema }),
  async (request, response) => {
    const input = loginSchema.parse(request.body)

    const campus = await CampusModel.findOne({
      slug: input.campusSlug,
      isActive: true,
    }).lean()

    if (!campus) {
      throw new HttpError(
        401,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect',
      )
    }

    const user = await UserModel.findOne({
      campusId: campus._id,
      email: input.email,
    }).select('+passwordHash')

    if (!user || !(await compare(input.password, user.passwordHash))) {
      throw new HttpError(
        401,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect',
      )
    }

    if (user.status === 'PENDING') {
      throw new HttpError(
        403,
        'ACCOUNT_PENDING',
        'Your student application is awaiting approval',
      )
    }

    if (user.status === 'REJECTED') {
      throw new HttpError(
        403,
        'APPLICATION_REJECTED',
        'Your student application was not approved',
      )
    }

    if (user.status !== 'ACTIVE') {
      throw new HttpError(
        403,
        'ACCOUNT_SUSPENDED',
        'This account is currently suspended',
      )
    }

    await user.populate({
      path: 'departmentId',
      select: 'name code',
      match: { campusId: campus._id },
    })

    const sessionId = createSessionId()
    const tokens = await issueSession(user, sessionId)

    setAuthCookies(
      response,
      tokens.accessToken,
      tokens.refreshToken,
    )

    response.json({
      data: {
        user: safeUser(user, campus),
      },
    })
  },
)

// REFRESH TOKEN
authRouter.post('/refresh', async (request, response) => {
  const token = request.cookies?.[refreshCookie]

  if (typeof token !== 'string') {
    throw new HttpError(
      401,
      'UNAUTHENTICATED',
      'Authentication is required',
    )
  }

  let claims: Awaited<ReturnType<typeof resolveRefreshClaims>>

  try {
    claims = await resolveRefreshClaims(token)
  } catch {
    clearAuthCookies(response)

    throw new HttpError(
      401,
      'INVALID_TOKEN',
      'Authentication is required',
    )
  }

  const session = await AuthSessionModel.findOne({
    _id: claims.sessionId,
    userId: claims.sub,
    campusId: claims.campusId,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).select('+refreshTokenHash')

  if (!session || session.refreshTokenHash !== tokenHash(token)) {
    clearAuthCookies(response)

    throw new HttpError(
      401,
      'INVALID_TOKEN',
      'Authentication is required',
    )
  }

  const [user, campus] = await Promise.all([
    UserModel.findOne({
      _id: claims.sub,
      campusId: claims.campusId,
    }),
    CampusModel.findOne({
      _id: claims.campusId,
      isActive: true,
    }).select('_id name slug'),
  ])

  if (!user || user.status !== 'ACTIVE' || !campus) {
    session.revokedAt = new Date()
    await session.save()

    clearAuthCookies(response)

    throw new HttpError(
      401,
      'UNAUTHENTICATED',
      'Authentication is required',
    )
  }

  const newAccess = sign(
    {
      sub: user._id.toString(),
      campusId: user.campusId.toString(),
      sessionId: session.id,
      tokenType: 'access',
    },
    config.jwtAccessSecret,
    { expiresIn: '15m' },
  )

  const newRefresh = sign(
    {
      sub: user._id.toString(),
      campusId: user.campusId.toString(),
      sessionId: session.id,
      tokenType: 'refresh',
      tokenId: randomUUID(),
    },
    config.jwtRefreshSecret,
    { expiresIn: '7d' },
  )

  session.refreshTokenHash = tokenHash(newRefresh)
  session.expiresAt = new Date(Date.now() + refreshLifetimeMs)

  await session.save()

  setAuthCookies(response, newAccess, newRefresh)

  response.json({
    data: {
      user: safeUser(user, campus),
    },
  })
})

// GET CURRENT USER
authRouter.get('/me', authenticate, async (request, response) => {
  const actor = request.auth!

  const [user, campus] = await Promise.all([
    UserModel.findOne({
      _id: actor.userId,
      campusId: actor.campusId,
    }).populate({
      path: 'departmentId',
      select: 'name code',
      match: { campusId: actor.campusId },
    }),
    CampusModel.findById(actor.campusId).select('_id name slug'),
  ])

  if (!user || !campus) {
    throw new HttpError(
      401,
      'UNAUTHENTICATED',
      'Authentication is required',
    )
  }

  response.json({
    data: {
      user: safeUser(user, campus),
    },
  })
})

// UPDATE PROFILE
authRouter.patch(
  '/me',
  authenticate,
  validate({ body: profileSchema }),
  async (request, response) => {
    const { name } = profileSchema.parse(request.body)

    const [user, campus] = await Promise.all([
      UserModel.findOneAndUpdate(
        {
          _id: request.auth!.userId,
          campusId: request.auth!.campusId,
          status: 'ACTIVE',
        },
        { $set: { name } },
        { new: true, runValidators: true },
      ),
      CampusModel.findById(request.auth!.campusId).select(
        '_id name slug',
      ),
    ])

    if (!user || !campus) {
      throw new HttpError(
        404,
        'USER_NOT_FOUND',
        'Account was not found',
      )
    }

    await user.populate({
      path: 'departmentId',
      select: 'name code',
      match: { campusId: campus._id },
    })

    response.json({
      data: {
        user: safeUser(user, campus),
      },
    })
  },
)

// GET PREFERENCES
authRouter.get(
  '/me/preferences',
  authenticate,
  async (request, response) => {
    const user = await UserModel.findOne({
      _id: request.auth!.userId,
      campusId: request.auth!.campusId,
    }).select('preferences').lean()

    if (!user) {
      throw new HttpError(
        404,
        'USER_NOT_FOUND',
        'Account was not found',
      )
    }

    response.json({
      data: user.preferences,
    })
  },
)

// UPDATE PREFERENCES
authRouter.patch(
  '/me/preferences',
  authenticate,
  validate({ body: preferencesSchema }),
  async (request, response) => {
    const preferences = preferencesSchema.parse(request.body)

    const user = await UserModel.findOneAndUpdate(
      {
        _id: request.auth!.userId,
        campusId: request.auth!.campusId,
      },
      { $set: { preferences } },
      { new: true, runValidators: true },
    ).select('preferences').lean()

    if (!user) {
      throw new HttpError(
        404,
        'USER_NOT_FOUND',
        'Account was not found',
      )
    }

    response.json({
      data: user.preferences,
    })
  },
)

// CHANGE PASSWORD
authRouter.post(
  '/change-password',
  authenticate,
  validate({ body: passwordChangeSchema }),
  async (request, response) => {
    const input = passwordChangeSchema.parse(request.body)

    const user = await UserModel.findOne({
      _id: request.auth!.userId,
      campusId: request.auth!.campusId,
    }).select('+passwordHash')

    if (
      !user ||
      !(await compare(input.currentPassword, user.passwordHash))
    ) {
      throw new HttpError(
        401,
        'CURRENT_PASSWORD_INCORRECT',
        'Current password is incorrect',
      )
    }

    user.passwordHash = await hash(input.newPassword, 12)
    await user.save()

    await AuthSessionModel.updateMany(
      {
        campusId: request.auth!.campusId,
        userId: request.auth!.userId,
        _id: { $ne: request.auth!.sessionId },
        revokedAt: { $exists: false },
      },
      { $set: { revokedAt: new Date() } },
    )

    response.json({
      data: {
        message:
          'Password updated. Other active sessions have been signed out.',
      },
    })
  },
)

// LOGOUT
authRouter.post(
  '/logout',
  authenticate,
  async (request, response) => {
    await AuthSessionModel.updateOne(
      {
        _id: request.auth!.sessionId,
        campusId: request.auth!.campusId,
        userId: request.auth!.userId,
      },
      { $set: { revokedAt: new Date() } },
    )

    clearAuthCookies(response)

    response.status(204).end()
  },
)

// ACCEPT FACULTY INVITATION
authRouter.post(
  '/accept-invitation',
  validate({ body: invitationSchema }),
  async (request, response) => {
    const input = invitationSchema.parse(request.body)

    const invitation = await FacultyInvitationModel.findOne({
      tokenHash: tokenHash(input.token),
      acceptedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).select('+tokenHash')

    if (!invitation) {
      throw new HttpError(
        404,
        'INVITATION_INVALID',
        'This invitation is invalid or expired',
      )
    }

    const campus = await CampusModel.findOne({
      _id: invitation.campusId,
      isActive: true,
    }).lean()

    if (!campus) {
      throw new HttpError(
        404,
        'INVITATION_INVALID',
        'This invitation is invalid or expired',
      )
    }

    const passwordHash = await hash(input.password, 12)

    const faculty = await UserModel.create({
      campusId: invitation.campusId,
      name: invitation.name,
      email: invitation.email,
      passwordHash,
      role: 'FACULTY',
      status: 'ACTIVE',
      authorizedDepartmentIds: invitation.departmentIds,
      permissions: invitation.permissions,
    })

    invitation.acceptedAt = new Date()
    await invitation.save()

    await AuditLogModel.create({
      campusId: campus._id,
      actorId: invitation.invitedBy,
      action: 'FACULTY_INVITATION_ACCEPTED',
      targetType: 'User',
      targetId: faculty._id.toString(),
      metadata: {
        email: faculty.email,
      },
    })

    response.status(201).json({
      data: {
        message:
          'Your faculty account is active. You may sign in.',
      },
    })
  },
)

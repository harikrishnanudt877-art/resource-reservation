import { createHash, randomBytes } from 'node:crypto'
import { compare } from 'bcryptjs'
import { Router, type Response } from 'express'
import mongoose, { Types } from 'mongoose'
import { rateLimit } from 'express-rate-limit'
import { sign } from 'jsonwebtoken'
import { z } from 'zod'
import { config } from '../../config/env'
import { authenticatePlatform, resolvePlatformRefreshClaims } from '../../middlewares/authenticate-platform'
import { validate } from '../../middlewares/validate'
import { CampusAdminInvitationModel } from '../../models/campus-admin-invitation.model'
import { CampusOnboardingRequestModel, CAMPUS_ONBOARDING_STATUSES } from '../../models/campus-onboarding-request.model'
import { CampusModel } from '../../models/campus.model'
import { PlatformAdminModel } from '../../models/platform-admin.model'
import { PlatformAdminSessionModel } from '../../models/platform-admin-session.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'

export const platformRouter = Router()

const accessCookie = 'cs_platform_access'
const refreshCookie = 'cs_platform_refresh'
const refreshLifetimeMs = 7 * 24 * 60 * 60 * 1000
const cookieBase = {
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'strict' as const,
}

const loginSchema = z.object({
  email: z.email().trim().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
})
const requestIdParams = z.object({ requestId: z.string().regex(/^[a-f\d]{24}$/i) })
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(CAMPUS_ONBOARDING_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
})
const rejectionBody = z.object({
  reason: z.string().trim().min(5).max(1000),
})

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function safePlatformAdmin(admin: { _id: Types.ObjectId; name: string; email: string }) {
  return { id: admin._id.toString(), name: admin.name, email: admin.email }
}

function setPlatformCookies(response: Response, accessToken: string, refreshToken: string): void {
  response.cookie(accessCookie, accessToken, {
    ...cookieBase,
    path: '/api/platform',
    maxAge: 15 * 60 * 1000,
  })
  response.cookie(refreshCookie, refreshToken, {
    ...cookieBase,
    path: '/api/platform/auth/refresh',
    maxAge: refreshLifetimeMs,
  })
}

function clearPlatformCookies(response: Response): void {
  response.clearCookie(accessCookie, { ...cookieBase, path: '/api/platform' })
  response.clearCookie(refreshCookie, { ...cookieBase, path: '/api/platform/auth/refresh' })
}

function createPlatformTokens(adminId: string, sessionId: string) {
  const claims = { sub: adminId, sessionId }
  return {
    accessToken: sign({ ...claims, tokenType: 'platform_access' }, config.jwtAccessSecret, { expiresIn: '15m' }),
    refreshToken: sign(
      { ...claims, tokenType: 'platform_refresh', tokenId: randomBytes(16).toString('hex') },
      config.jwtRefreshSecret,
      { expiresIn: '7d' },
    ),
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'PLATFORM_LOGIN_RATE_LIMITED', message: 'Too many sign-in attempts. Try again later.' } },
})

platformRouter.post('/auth/login', loginLimiter, validate({ body: loginSchema }), async (request, response) => {
  const input = loginSchema.parse(request.body)
  const admin = await PlatformAdminModel.findOne({ email: input.email }).select('+passwordHash')
  if (!admin || !admin.isActive || !(await compare(input.password, admin.passwordHash))) {
    throw new HttpError(401, 'INVALID_PLATFORM_CREDENTIALS', 'Email or password is incorrect')
  }

  const sessionId = new Types.ObjectId()
  const tokens = createPlatformTokens(admin._id.toString(), sessionId.toString())
  await PlatformAdminSessionModel.create({
    _id: sessionId,
    platformAdminId: admin._id,
    refreshTokenHash: hashToken(tokens.refreshToken),
    expiresAt: new Date(Date.now() + refreshLifetimeMs),
  })
  admin.lastLoginAt = new Date()
  await admin.save()
  setPlatformCookies(response, tokens.accessToken, tokens.refreshToken)
  response.json({ data: { user: safePlatformAdmin(admin) } })
})

platformRouter.post('/auth/refresh', async (request, response) => {
  const token = request.cookies?.[refreshCookie]
  if (typeof token !== 'string') throw new HttpError(401, 'PLATFORM_UNAUTHENTICATED', 'Platform authentication is required')

  let claims: ReturnType<typeof resolvePlatformRefreshClaims>
  try {
    claims = resolvePlatformRefreshClaims(token)
  } catch {
    clearPlatformCookies(response)
    throw new HttpError(401, 'INVALID_PLATFORM_TOKEN', 'Platform authentication is required')
  }

  const session = await PlatformAdminSessionModel.findOne({
    _id: claims.sessionId,
    platformAdminId: claims.sub,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).select('+refreshTokenHash')
  const admin = await PlatformAdminModel.findOne({ _id: claims.sub, isActive: true })
  if (!session || !admin || session.refreshTokenHash !== hashToken(token)) {
    clearPlatformCookies(response)
    throw new HttpError(401, 'INVALID_PLATFORM_TOKEN', 'Platform authentication is required')
  }

  const tokens = createPlatformTokens(admin._id.toString(), session._id.toString())
  const updated = await PlatformAdminSessionModel.updateOne({
    _id: session._id,
    platformAdminId: admin._id,
    refreshTokenHash: hashToken(token),
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }, {
    $set: {
      refreshTokenHash: hashToken(tokens.refreshToken),
      expiresAt: new Date(Date.now() + refreshLifetimeMs),
    },
  })
  if (updated.modifiedCount !== 1) {
    clearPlatformCookies(response)
    throw new HttpError(401, 'INVALID_PLATFORM_TOKEN', 'Platform authentication is required')
  }
  setPlatformCookies(response, tokens.accessToken, tokens.refreshToken)
  response.json({ data: { user: safePlatformAdmin(admin) } })
})

platformRouter.use(authenticatePlatform)

platformRouter.get('/auth/me', async (request, response) => {
  const admin = await PlatformAdminModel.findOne({
    _id: request.platformAuth!.platformAdminId,
    isActive: true,
  }).select('_id name email').lean()
  if (!admin) throw new HttpError(401, 'PLATFORM_UNAUTHENTICATED', 'Platform authentication is required')
  response.json({ data: { user: safePlatformAdmin(admin) } })
})

platformRouter.post('/auth/logout', async (request, response) => {
  await PlatformAdminSessionModel.updateOne({
    _id: request.platformAuth!.sessionId,
    platformAdminId: request.platformAuth!.platformAdminId,
    revokedAt: { $exists: false },
  }, { $set: { revokedAt: new Date() } })
  clearPlatformCookies(response)
  response.status(204).end()
})

platformRouter.get('/onboarding', validate({ query: listQuery }), async (request, response) => {
  const input = listQuery.parse(request.query)
  const filter: Record<string, unknown> = {}
  if (input.status) filter.status = input.status
  if (input.search) {
    const escaped = input.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { collegeName: { $regex: escaped, $options: 'i' } },
      { slug: { $regex: escaped, $options: 'i' } },
      { contactName: { $regex: escaped, $options: 'i' } },
      { contactEmail: { $regex: escaped, $options: 'i' } },
    ]
  }
  const [requests, total] = await Promise.all([
    CampusOnboardingRequestModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((input.page - 1) * input.pageSize)
      .limit(input.pageSize)
      .lean(),
    CampusOnboardingRequestModel.countDocuments(filter),
  ])
  const campusIds = requests.flatMap((item) => item.campusId ? [item.campusId] : [])
  const adminCampuses = campusIds.length
    ? await UserModel.distinct('campusId', { campusId: { $in: campusIds }, role: 'ADMIN' })
    : []
  const adminCampusIds = new Set(adminCampuses.map(String))

  response.json({
    data: requests.map((item) => ({
      id: item._id.toString(),
      collegeName: item.collegeName,
      slug: item.slug,
      allowedEmailDomains: item.allowedEmailDomains,
      contactName: item.contactName,
      contactEmail: item.contactEmail,
      status: item.status,
      createdAt: item.createdAt,
      rejectionReason: item.rejectionReason,
      campusId: item.campusId?.toString() ?? null,
      firstAdminCreated: item.campusId ? adminCampusIds.has(item.campusId.toString()) : false,
    })),
    pagination: {
      page: input.page,
      pageSize: input.pageSize,
      total,
      pages: Math.ceil(total / input.pageSize),
    },
  })
})

platformRouter.post('/onboarding/:requestId/approve', validate({ params: requestIdParams }), async (request, response) => {
  const { requestId } = requestIdParams.parse(request.params)
  const platformAdminId = new Types.ObjectId(request.platformAuth!.platformAdminId)
  const rawToken = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const session = await mongoose.startSession()
  let approval: { campusId: Types.ObjectId; campusName: string; campusSlug: string; invitationId: Types.ObjectId } | undefined
  try {
    try {
      await session.withTransaction(async () => {
        const onboarding = await CampusOnboardingRequestModel.findOne({
          _id: requestId,
          status: 'PENDING',
        }).session(session)
        if (!onboarding) throw new HttpError(404, 'ONBOARDING_REQUEST_NOT_FOUND', 'Pending onboarding request was not found')
        if (await CampusModel.exists({ slug: onboarding.slug }).session(session)) {
          throw new HttpError(409, 'COLLEGE_SLUG_TAKEN', 'A college with this URL slug is already registered')
        }

        const campus = new CampusModel({
          name: onboarding.collegeName,
          slug: onboarding.slug,
          allowedEmailDomains: onboarding.allowedEmailDomains,
          registrationOpen: false,
          isActive: true,
          reservationPolicy: { maxAdvanceDays: 30, maxDurationMinutes: 240, requireApproval: false },
        })
        await campus.save({ session })
        const invitation = new CampusAdminInvitationModel({
          campusId: campus._id,
          onboardingRequestId: onboarding._id,
          name: onboarding.contactName,
          email: onboarding.contactEmail,
          tokenHash: hashToken(rawToken),
          expiresAt,
          issuedBy: platformAdminId,
        })
        await invitation.save({ session })
        onboarding.status = 'APPROVED'
        onboarding.reviewedBy = platformAdminId
        onboarding.reviewedAt = new Date()
        onboarding.campusId = campus._id
        await onboarding.save({ session })
        approval = {
          campusId: campus._id,
          campusName: campus.name,
          campusSlug: campus.slug,
          invitationId: invitation._id,
        }
      })
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        throw new HttpError(409, 'COLLEGE_ALREADY_PROVISIONED', 'This college request conflicts with an existing college or provisioning request')
      }
      throw error
    }
  } finally {
    await session.endSession()
  }
  if (!approval) throw new HttpError(500, 'ONBOARDING_APPROVAL_FAILED', 'The onboarding request could not be approved')
  response.setHeader('Cache-Control', 'no-store')
  response.status(201).json({
    data: {
      campus: { id: approval.campusId.toString(), name: approval.campusName, slug: approval.campusSlug },
      invitation: {
        id: approval.invitationId.toString(),
        token: rawToken,
        expiresAt,
        delivery: 'manual-copy',
      },
    },
  })
})

platformRouter.post('/onboarding/:requestId/reject', validate({ params: requestIdParams, body: rejectionBody }), async (request, response) => {
  const { requestId } = requestIdParams.parse(request.params)
  const { reason } = rejectionBody.parse(request.body)
  const updated = await CampusOnboardingRequestModel.findOneAndUpdate({
    _id: requestId,
    status: 'PENDING',
  }, {
    $set: {
      status: 'REJECTED',
      reviewedBy: request.platformAuth!.platformAdminId,
      reviewedAt: new Date(),
      rejectionReason: reason,
    },
  }, { new: true, runValidators: true }).select('_id status')
  if (!updated) throw new HttpError(404, 'ONBOARDING_REQUEST_NOT_FOUND', 'Pending onboarding request was not found')
  response.json({ data: { id: updated._id.toString(), status: updated.status } })
})

platformRouter.post('/onboarding/:requestId/admin-invitation', validate({ params: requestIdParams }), async (request, response) => {
  const { requestId } = requestIdParams.parse(request.params)
  const rawToken = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const session = await mongoose.startSession()
  let invitationId: Types.ObjectId | undefined
  try {
    await session.withTransaction(async () => {
      const onboarding = await CampusOnboardingRequestModel.findOne({
        _id: requestId,
        status: 'APPROVED',
        campusId: { $exists: true },
      }).session(session)
      if (!onboarding?.campusId) throw new HttpError(404, 'APPROVED_ONBOARDING_NOT_FOUND', 'Approved college request was not found')
      if (await UserModel.exists({ campusId: onboarding.campusId, role: 'ADMIN' }).session(session)) {
        throw new HttpError(409, 'FIRST_ADMIN_ALREADY_CREATED', 'The college already has an Admin account')
      }
      const invitation = await CampusAdminInvitationModel.findOneAndUpdate({
        onboardingRequestId: onboarding._id,
        acceptedAt: { $exists: false },
      }, {
        $set: {
          tokenHash: hashToken(rawToken),
          expiresAt,
          issuedBy: request.platformAuth!.platformAdminId,
        },
      }, { new: true, session })
      if (!invitation) throw new HttpError(409, 'INVITATION_STILL_VALID', 'An active Admin invitation already exists or this request has no invitation')
      invitationId = invitation._id
    })
  } finally {
    await session.endSession()
  }
  if (!invitationId) throw new HttpError(500, 'INVITATION_REISSUE_FAILED', 'The Admin invitation could not be renewed')
  response.setHeader('Cache-Control', 'no-store')
  response.json({ data: { id: invitationId.toString(), token: rawToken, expiresAt, delivery: 'manual-copy' } })
})

import { createHash } from 'node:crypto'
import { hash } from 'bcryptjs'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import mongoose from 'mongoose'
import { z } from 'zod'
import { CampusAdminInvitationModel } from '../../models/campus-admin-invitation.model'
import { CampusModel } from '../../models/campus.model'
import { AuditLogModel } from '../../models/audit-log.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'
import { validate } from '../../middlewares/validate'

export const campusAdminInvitationRouter = Router()

const invitationSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128),
})
const acceptLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
})

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

campusAdminInvitationRouter.post('/accept-campus-admin-invitation', acceptLimiter, validate({ body: invitationSchema }), async (request, response) => {
  const input = invitationSchema.parse(request.body)
  const tokenHash = hashToken(input.token)
  const validInvitation = await CampusAdminInvitationModel.exists({
    tokenHash,
    acceptedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  })
  if (!validInvitation) throw new HttpError(404, 'INVITATION_INVALID', 'This invitation is invalid, expired or already used')
  const passwordHash = await hash(input.password, 12)
  const session = await mongoose.startSession()
  let createdAdminId: string | undefined

  try {
    await session.withTransaction(async () => {
      const invitation = await CampusAdminInvitationModel.findOneAndUpdate({
        tokenHash,
        acceptedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      }, {
        $set: { acceptedAt: new Date() },
      }, { new: true, session })
      if (!invitation) throw new HttpError(404, 'INVITATION_INVALID', 'This invitation is invalid, expired or already used')

      const campus = await CampusModel.findOne({ _id: invitation.campusId, isActive: true }).session(session)
      if (!campus) throw new HttpError(404, 'INVITATION_INVALID', 'This invitation is invalid, expired or already used')
      if (!campus.allowedEmailDomains.includes(invitation.email.split('@').at(-1) ?? '')) {
        throw new HttpError(409, 'INVITATION_POLICY_CHANGED', 'This Admin invitation no longer matches the campus email policy')
      }

      const existingUser = await UserModel.exists({
        campusId: campus._id,
        email: invitation.email,
      }).session(session)
      if (existingUser) throw new HttpError(409, 'COLLEGE_ADMIN_ACCOUNT_EXISTS', 'An account already exists for this invitation email')
      const existingAdmin = await UserModel.exists({
        campusId: campus._id,
        role: 'ADMIN',
      }).session(session)
      if (existingAdmin) throw new HttpError(409, 'COLLEGE_ADMIN_ALREADY_CREATED', 'This college already has an Admin account')

      const [admin] = await UserModel.create([{
        campusId: campus._id,
        name: invitation.name,
        email: invitation.email,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        authorizedDepartmentIds: [],
        permissions: ['*'],
      }], { session })
      if (!admin) throw new HttpError(500, 'COLLEGE_ADMIN_PROVISION_FAILED', 'The first Admin account could not be created')
      await AuditLogModel.create([{
        campusId: campus._id,
        actorId: admin._id,
        action: 'COLLEGE_FIRST_ADMIN_ACTIVATED',
        targetType: 'User',
        targetId: admin._id.toString(),
        metadata: { onboardingRequestId: invitation.onboardingRequestId.toString() },
      }], { session })
      createdAdminId = admin._id.toString()
    })
  } finally {
    await session.endSession()
  }

  if (!createdAdminId) throw new HttpError(500, 'COLLEGE_ADMIN_PROVISION_FAILED', 'The first Admin account could not be created')
  response.status(201).json({
    data: {
      id: createdAdminId,
      message: 'Your college Admin account is ready. Sign in using your college and email.',
    },
  })
})

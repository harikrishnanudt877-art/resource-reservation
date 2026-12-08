import { Router } from 'express'
import mongoose, { Types } from 'mongoose'
import { z } from 'zod'
import { authenticate, requirePermission, requireRoles } from '../../middlewares/authenticate'
import { validate } from '../../middlewares/validate'
import { AuditLogModel } from '../../models/audit-log.model'
import { NotificationModel } from '../../models/notification.model'
import { UserModel } from '../users/user.model'
import { HttpError } from '../../utils/http-error'

export const approvalRouter = Router()
const idParams = z.object({ userId: z.string().regex(/^[a-f\d]{24}$/i) })
const decisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(1000).optional(),
}).refine((value) => value.decision !== 'REJECT' || Boolean(value.reason?.trim()), {
  message: 'A reason is required when rejecting an application',
  path: ['reason'],
})
const bulkSchema = z.object({
  userIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100),
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(1000).optional(),
}).refine((value) => value.decision !== 'REJECT' || Boolean(value.reason?.trim()), {
  message: 'A reason is required when rejecting applications',
  path: ['reason'],
})

approvalRouter.use(authenticate, requireRoles('ADMIN', 'FACULTY'), requirePermission('students:approve'))

function departmentScope(request: Express.Request): Record<string, unknown> {
  const actor = request.auth!
  return actor.role === 'ADMIN'
    ? { campusId: new Types.ObjectId(actor.campusId) }
    : {
        campusId: new Types.ObjectId(actor.campusId),
        departmentId: { $in: actor.departmentIds.map((id) => new Types.ObjectId(id)) },
      }
}

approvalRouter.get('/', async (request, response) => {
  const page = Math.max(1, Number(request.query.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize) || 25))
  const filter: Record<string, unknown> = {
    ...departmentScope(request),
    role: 'STUDENT',
    status: 'PENDING',
  }
  if (typeof request.query.search === 'string' && request.query.search.trim()) {
    const escaped = request.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { registerNumber: { $regex: escaped, $options: 'i' } },
    ]
  }
  const [items, total] = await Promise.all([
    UserModel.find(filter)
      .select('name email registerNumber departmentId academicYear createdAt')
      .populate({ path: 'departmentId', select: 'name code', match: { campusId: request.auth!.campusId } })
      .sort({ createdAt: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    UserModel.countDocuments(filter),
  ])
  response.json({ data: items, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } })
})

async function decide(request: Express.Request, userId: string, decision: 'APPROVE' | 'REJECT', reason?: string) {
  const actor = request.auth!
  const session = await mongoose.startSession()
  let decidedId = ''
  try {
    await session.withTransaction(async () => {
      const user = await UserModel.findOneAndUpdate({
        _id: userId,
        ...departmentScope(request),
        role: 'STUDENT',
        status: 'PENDING',
      }, {
        $set: {
          status: decision === 'APPROVE' ? 'ACTIVE' : 'REJECTED',
          reviewedBy: new Types.ObjectId(actor.userId),
          reviewedAt: new Date(),
          ...(decision === 'REJECT' ? { rejectionReason: reason } : {}),
        },
        ...(decision === 'APPROVE' ? { $unset: { rejectionReason: 1 } } : {}),
      }, { new: true, session })
      if (!user) throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'No pending application was found')
      await NotificationModel.create([{
        campusId: actor.campusId,
        userId: user._id,
        type: `APPLICATION_${decision}`,
        title: decision === 'APPROVE' ? 'Application approved' : 'Application update',
        message: decision === 'APPROVE'
          ? 'Your student registration has been approved. You can now sign in.'
          : `Your student registration was not approved. Reason: ${reason}`,
      }], { session })
      await AuditLogModel.create([{
        campusId: actor.campusId,
        actorId: actor.userId,
        action: `STUDENT_APPLICATION_${decision}`,
        targetType: 'User',
        targetId: user._id.toString(),
        metadata: decision === 'REJECT' ? { reason } : {},
      }], { session })
      decidedId = user._id.toString()
    })
  } finally {
    await session.endSession()
  }
  return decidedId
}

approvalRouter.post('/bulk', validate({ body: bulkSchema }), async (request, response) => {
  const input = bulkSchema.parse(request.body)
  const uniqueIds = [...new Set(input.userIds)]
  const decidedIds: string[] = []
  for (const userId of uniqueIds) {
    await decide(request, userId, input.decision, input.reason)
    decidedIds.push(userId)
  }
  response.json({ data: { updated: decidedIds.length, userIds: decidedIds } })
})

approvalRouter.post('/:userId', validate({ params: idParams, body: decisionSchema }), async (request, response) => {
  const { userId } = idParams.parse(request.params)
  const input = decisionSchema.parse(request.body)
  await decide(request, userId, input.decision, input.reason)
  response.json({ data: { userId, status: input.decision === 'APPROVE' ? 'ACTIVE' : 'REJECTED' } })
})

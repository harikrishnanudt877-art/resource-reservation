import { Router } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { authenticate } from '../../middlewares/authenticate'
import { NotificationModel } from '../../models/notification.model'
import { HttpError } from '../../utils/http-error'

export const notificationRouter = Router()
notificationRouter.use(authenticate)

notificationRouter.get('/', async (request, response) => {
  const page = Math.max(1, Number(request.query.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize) || 25))
  const filter = {
    campusId: new Types.ObjectId(request.auth!.campusId),
    userId: new Types.ObjectId(request.auth!.userId),
  }
  const [items, total, unread] = await Promise.all([
    NotificationModel.find(filter).select('-campusId -userId').sort({ createdAt: -1 })
      .skip((page - 1) * pageSize).limit(pageSize).lean(),
    NotificationModel.countDocuments(filter),
    NotificationModel.countDocuments({ ...filter, readAt: { $exists: false } }),
  ])
  response.json({ data: items, unread, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } })
})

notificationRouter.post('/read-all', async (request, response) => {
  const result = await NotificationModel.updateMany({
    campusId: request.auth!.campusId,
    userId: request.auth!.userId,
    readAt: { $exists: false },
  }, { $set: { readAt: new Date() } })
  response.json({ data: { updated: result.modifiedCount } })
})

notificationRouter.patch('/:notificationId/read', async (request, response) => {
  const notificationId = z.string().regex(/^[a-f\d]{24}$/i).parse(request.params.notificationId)
  const result = await NotificationModel.updateOne({
    _id: notificationId,
    campusId: request.auth!.campusId,
    userId: request.auth!.userId,
    readAt: { $exists: false },
  }, { $set: { readAt: new Date() } })
  if (!result.matchedCount) throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification was not found')
  response.json({ data: { id: notificationId, read: true } })
})

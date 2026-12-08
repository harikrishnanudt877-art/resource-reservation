import { model, Schema, Types } from 'mongoose'

const notificationSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, maxlength: 40 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  readAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

notificationSchema.index({ campusId: 1, userId: 1, createdAt: -1 })

export const NotificationModel = model('Notification', notificationSchema)

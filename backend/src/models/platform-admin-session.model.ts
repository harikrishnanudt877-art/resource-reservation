import { model, Schema, Types } from 'mongoose'

const platformAdminSessionSchema = new Schema({
  platformAdminId: { type: Types.ObjectId, ref: 'PlatformAdmin', required: true, index: true },
  refreshTokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  revokedAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

export const PlatformAdminSessionModel = model('PlatformAdminSession', platformAdminSessionSchema)

import { model, Schema } from 'mongoose'

const platformAdminSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  passwordHash: { type: String, required: true, select: false },
  isActive: { type: Boolean, default: true },
  lastLoginAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

export const PlatformAdminModel = model('PlatformAdmin', platformAdminSchema)

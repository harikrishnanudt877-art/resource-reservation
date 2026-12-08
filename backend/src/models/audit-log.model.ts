import { model, Schema, Types } from 'mongoose'

const auditLogSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  actorId: { type: Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true, maxlength: 100 },
  targetType: { type: String, required: true, maxlength: 80 },
  targetId: { type: String, required: true, maxlength: 100 },
  metadata: { type: Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, strict: 'throw' })

auditLogSchema.index({ campusId: 1, createdAt: -1 })

export const AuditLogModel = model('AuditLog', auditLogSchema)

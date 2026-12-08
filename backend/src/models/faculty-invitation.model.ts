import { model, Schema, Types } from 'mongoose'

const facultyInvitationSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  departmentIds: { type: [{ type: Types.ObjectId, ref: 'Department' }], required: true },
  permissions: { type: [String], default: [] },
  tokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  acceptedAt: { type: Date },
  invitedBy: { type: Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' })

facultyInvitationSchema.index({ campusId: 1, email: 1, acceptedAt: 1 })

export const FacultyInvitationModel = model('FacultyInvitation', facultyInvitationSchema)

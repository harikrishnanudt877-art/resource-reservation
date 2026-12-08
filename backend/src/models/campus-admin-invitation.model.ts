import { model, Schema, Types } from 'mongoose'

const campusAdminInvitationSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  onboardingRequestId: { type: Types.ObjectId, ref: 'CampusOnboardingRequest', required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  tokenHash: { type: String, required: true, select: false, unique: true },
  expiresAt: { type: Date, required: true, index: true },
  acceptedAt: { type: Date },
  issuedBy: { type: Types.ObjectId, ref: 'PlatformAdmin', required: true },
}, { timestamps: true, strict: 'throw' })

export const CampusAdminInvitationModel = model('CampusAdminInvitation', campusAdminInvitationSchema)

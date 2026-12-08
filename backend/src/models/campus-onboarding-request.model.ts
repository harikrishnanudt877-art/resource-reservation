import { model, Schema, Types } from 'mongoose'

export const CAMPUS_ONBOARDING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const

const campusOnboardingRequestSchema = new Schema({
  collegeName: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
  allowedEmailDomains: { type: [String], required: true },
  contactName: { type: String, required: true, trim: true, maxlength: 120 },
  contactEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  status: { type: String, enum: CAMPUS_ONBOARDING_STATUSES, default: 'PENDING', required: true },
  reviewedBy: { type: Types.ObjectId, ref: 'PlatformAdmin' },
  reviewedAt: { type: Date },
  rejectionReason: { type: String, trim: true, maxlength: 1000 },
  campusId: { type: Types.ObjectId, ref: 'Campus' },
}, { timestamps: true, strict: 'throw' })

campusOnboardingRequestSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } },
)
campusOnboardingRequestSchema.index({ status: 1, createdAt: -1 })

export const CampusOnboardingRequestModel = model('CampusOnboardingRequest', campusOnboardingRequestSchema)

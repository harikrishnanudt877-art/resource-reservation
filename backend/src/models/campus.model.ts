import { model, Schema, type InferSchemaType } from 'mongoose'

const campusSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 80 },
  allowedEmailDomains: { type: [String], default: [] },
  registrationOpen: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  reservationPolicy: {
    maxAdvanceDays: { type: Number, default: 30, min: 1, max: 365 },
    maxDurationMinutes: { type: Number, default: 240, min: 15, max: 1440 },
    requireApproval: { type: Boolean, default: false },
  },
}, { timestamps: true, strict: 'throw' })

export type Campus = InferSchemaType<typeof campusSchema>
export const CampusModel = model('Campus', campusSchema, 'campus')

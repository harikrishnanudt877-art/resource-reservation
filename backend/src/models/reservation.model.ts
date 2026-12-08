import { model, Schema, Types } from 'mongoose'

export const RESERVATION_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'] as const

const reservationSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  resourceId: { type: Types.ObjectId, ref: 'Resource', required: true },
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  purpose: { type: String, required: true, trim: true, maxlength: 500 },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  status: { type: String, enum: RESERVATION_STATUSES, required: true, default: 'CONFIRMED' },
  reviewedBy: { type: Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

reservationSchema.index({ campusId: 1, resourceId: 1, startAt: 1, endAt: 1 })
reservationSchema.index({ campusId: 1, startAt: 1, status: 1 })

export const ReservationModel = model('Reservation', reservationSchema)

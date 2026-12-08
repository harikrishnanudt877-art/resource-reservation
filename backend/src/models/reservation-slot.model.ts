import { model, Schema, Types } from 'mongoose'

const reservationSlotSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true },
  resourceId: { type: Types.ObjectId, ref: 'Resource', required: true },
  reservationId: { type: Types.ObjectId, ref: 'Reservation', required: true },
  slotStart: { type: Date, required: true },
}, { versionKey: false, strict: 'throw' })

reservationSlotSchema.index({ campusId: 1, resourceId: 1, slotStart: 1 }, { unique: true })
reservationSlotSchema.index({ reservationId: 1 })

export const ReservationSlotModel = model('ReservationSlot', reservationSlotSchema)

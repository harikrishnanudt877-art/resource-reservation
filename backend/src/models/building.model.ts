import { model, Schema, Types } from 'mongoose'

const buildingSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  address: { type: String, trim: true, maxlength: 250 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, strict: 'throw' })

buildingSchema.index({ campusId: 1, code: 1 }, { unique: true })
buildingSchema.index({ campusId: 1, name: 1 }, { unique: true })

export const BuildingModel = model('Building', buildingSchema)

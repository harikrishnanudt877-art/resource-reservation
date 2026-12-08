import { model, Schema, Types, type InferSchemaType } from 'mongoose'

const departmentSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, strict: 'throw' })

departmentSchema.index({ campusId: 1, code: 1 }, { unique: true })
departmentSchema.index({ campusId: 1, name: 1 }, { unique: true })

export type Department = InferSchemaType<typeof departmentSchema>
export const DepartmentModel = model('Department', departmentSchema)

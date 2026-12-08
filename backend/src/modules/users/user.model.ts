import { model, Schema, Types, type InferSchemaType } from 'mongoose'

export const USER_ROLES = ['ADMIN', 'FACULTY', 'STUDENT'] as const
export type UserRole = typeof USER_ROLES[number]
export const USER_STATUSES = ['ACTIVE', 'PENDING', 'REJECTED', 'SUSPENDED'] as const
export type UserStatus = typeof USER_STATUSES[number]

const userSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  registerNumber: { type: String, trim: true, uppercase: true, maxlength: 50 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: USER_ROLES, required: true },
  status: { type: String, enum: USER_STATUSES, required: true },
  departmentId: { type: Types.ObjectId, ref: 'Department' },
  academicYear: { type: Number, enum: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], min: 1, max: 10 },
  authorizedDepartmentIds: { type: [{ type: Types.ObjectId, ref: 'Department' }], default: [] },
  permissions: { type: [String], default: [] },
  preferences: {
    bookingUpdates: { type: Boolean, default: true },
    reservationReminders: { type: Boolean, default: true },
    campusAnnouncements: { type: Boolean, default: true },
    emailNotifications: { type: Boolean, default: true },
    weeklyDigest: { type: Boolean, default: false },
  },
  reviewedBy: { type: Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  rejectionReason: { type: String, trim: true, maxlength: 1000 },
  deactivatedAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

userSchema.index({ campusId: 1, email: 1 }, { unique: true })
userSchema.index(
  { campusId: 1, registerNumber: 1 },
  { unique: true, partialFilterExpression: { registerNumber: { $type: 'string' } } },
)
userSchema.index({ campusId: 1, role: 1, status: 1, departmentId: 1 })

export type User = InferSchemaType<typeof userSchema>
export const UserModel = model('User', userSchema)

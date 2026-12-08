import { model, Schema, Types, type InferSchemaType } from 'mongoose'

const authSessionSchema = new Schema({
  campusId: { type: Types.ObjectId, ref: 'Campus', required: true, index: true },
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  refreshTokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  revokedAt: { type: Date },
}, { timestamps: true, strict: 'throw' })

export type AuthSession = InferSchemaType<typeof authSessionSchema>
export const AuthSessionModel = model('AuthSession', authSessionSchema)

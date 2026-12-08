import { Types } from 'mongoose'

export function createSessionId(): string {
  return new Types.ObjectId().toString()
}

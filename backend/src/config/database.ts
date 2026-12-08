import mongoose from 'mongoose'
import { config } from './env'

export async function connectDatabase(): Promise<void> {
  await mongoose.connect(config.mongodbUri)
  console.log('MongoDB connected')
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect()
}

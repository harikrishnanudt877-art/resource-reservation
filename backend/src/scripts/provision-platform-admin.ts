import 'dotenv/config'
import { hash } from 'bcryptjs'
import mongoose from 'mongoose'
import { PlatformAdminModel } from '../models/platform-admin.model'

async function provisionPlatformAdmin(): Promise<void> {
  const required = ['MONGODB_URI', 'PLATFORM_ADMIN_NAME', 'PLATFORM_ADMIN_EMAIL', 'PLATFORM_ADMIN_PASSWORD'] as const
  const missing = required.filter((key) => !process.env[key]?.trim())
  if (missing.length) throw new Error(`Missing required provisioning settings: ${missing.join(', ')}`)

  const password = process.env.PLATFORM_ADMIN_PASSWORD!
  if (password.length < 16) throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 16 characters')
  await mongoose.connect(process.env.MONGODB_URI!)

  const email = process.env.PLATFORM_ADMIN_EMAIL!.trim().toLowerCase()
  const existing = await PlatformAdminModel.findOne({ email }).select('_id isActive').lean()
  if (existing) {
    if (!existing.isActive) throw new Error('The configured platform operator is inactive; refusing to alter the account.')
    console.log('The configured platform operator already exists; no account changes were made.')
    return
  }

  await PlatformAdminModel.create({
    name: process.env.PLATFORM_ADMIN_NAME!.trim(),
    email,
    passwordHash: await hash(password, 12),
    isActive: true,
  })
  console.log('Platform operator provisioned.')
}

void provisionPlatformAdmin()
  .catch((error: unknown) => {
    console.error('Platform operator provisioning failed', error instanceof Error ? error.message : 'Unknown error')
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })

import 'dotenv/config'
import { hash } from 'bcryptjs'
import mongoose from 'mongoose'
import { CampusModel } from '../models/campus.model'
import { UserModel } from '../modules/users/user.model'

async function provisionAdmin(): Promise<void> {
  const required = [
    'MONGODB_URI',
    'INITIAL_CAMPUS_NAME',
    'INITIAL_CAMPUS_SLUG',
    'INITIAL_ADMIN_NAME',
    'INITIAL_ADMIN_EMAIL',
    'INITIAL_ADMIN_PASSWORD',
  ] as const
  const missing = required.filter((key) => !process.env[key]?.trim())
  if (missing.length) throw new Error(`Missing required provisioning settings: ${missing.join(', ')}`)

  const password = process.env.INITIAL_ADMIN_PASSWORD!
  if (password.length < 16) throw new Error('INITIAL_ADMIN_PASSWORD must be at least 16 characters')
  await mongoose.connect(process.env.MONGODB_URI!)
  const slug = process.env.INITIAL_CAMPUS_SLUG!.trim().toLowerCase()
  let campus = await CampusModel.findOne({ slug })
  if (!campus) {
    campus = await CampusModel.create({
      name: process.env.INITIAL_CAMPUS_NAME!.trim(),
      slug,
      allowedEmailDomains: (process.env.INITIAL_CAMPUS_EMAIL_DOMAINS ?? '')
        .split(',')
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean),
      registrationOpen: true,
      isActive: true,
    })
  } else if (!campus.isActive) {
    throw new Error('The configured campus is inactive; refusing to provision an administrator')
  }

  const email = process.env.INITIAL_ADMIN_EMAIL!.trim().toLowerCase()
  const existing = await UserModel.findOne({ campusId: campus._id, email })
  if (existing) {
    if (existing.role !== 'ADMIN') throw new Error('The configured email already belongs to a non-admin account')
    console.log('The configured administrator already exists; no account changes were made.')
    return
  }
  const campusAdmin = await UserModel.findOne({ campusId: campus._id, role: 'ADMIN' }).select('_id').lean()
  if (campusAdmin) {
    throw new Error('An Admin account already exists at this campus under a different email; refusing to create another account.')
  }
  await UserModel.create({
    campusId: campus._id,
    name: process.env.INITIAL_ADMIN_NAME!.trim(),
    email,
    passwordHash: await hash(password, 12),
    role: 'ADMIN',
    status: 'ACTIVE',
    authorizedDepartmentIds: [],
    permissions: ['*'],
  })
  console.log('Initial campus administrator provisioned.')
}

void provisionAdmin()
  .catch((error: unknown) => {
    console.error('Administrator provisioning failed', error instanceof Error ? error.message : 'Unknown error')
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })

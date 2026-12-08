import 'dotenv/config'
import { hash } from 'bcryptjs'
import mongoose from 'mongoose'
import { emitKeypressEvents } from 'node:readline'
import { z } from 'zod'
import { AuthSessionModel } from '../models/auth-session.model'
import { CampusModel } from '../models/campus.model'
import { UserModel } from '../modules/users/user.model'

class AdminPasswordResetError extends Error {}

interface Keypress {
  ctrl?: boolean
  name?: string
}

function readHidden(prompt: string): Promise<string> {
  const input = process.stdin
  if (!input.isTTY || !process.stdout.isTTY) {
    throw new AdminPasswordResetError('Run this command in an interactive terminal so the new password is not echoed.')
  }

  emitKeypressEvents(input)
  input.setRawMode(true)
  input.resume()
  process.stdout.write(prompt)

  return new Promise((resolve, reject) => {
    let value = ''
    const cleanup = () => {
      input.off('keypress', onKeypress)
      input.setRawMode(false)
      process.stdout.write('\n')
    }
    const onKeypress = (character: string, key: Keypress) => {
      if (key.ctrl && key.name === 'c') {
        cleanup()
        reject(new AdminPasswordResetError('Password reset cancelled.'))
        return
      }
      if (key.name === 'return' || key.name === 'enter') {
        cleanup()
        resolve(value)
        return
      }
      if (key.name === 'backspace') {
        value = Array.from(value).slice(0, -1).join('')
        return
      }
      if (!key.ctrl) value += character
    }
    input.on('keypress', onKeypress)
  })
}

async function resetAdminPassword(): Promise<void> {
  const mongodbUri = process.env.MONGODB_URI?.trim()
  const campusSlug = process.env.INITIAL_CAMPUS_SLUG?.trim().toLowerCase()
  const parsedEmail = z.email().safeParse(process.env.INITIAL_ADMIN_EMAIL?.trim())
  if (!mongodbUri || !campusSlug || !parsedEmail.success) {
    throw new AdminPasswordResetError('MONGODB_URI, INITIAL_CAMPUS_SLUG, and INITIAL_ADMIN_EMAIL must be configured.')
  }
  const email = parsedEmail.data.toLowerCase()

  await mongoose.connect(mongodbUri)
  try {
    const campus = await CampusModel.findOne({ slug: campusSlug, isActive: true }).select('_id').lean()
    if (!campus) throw new AdminPasswordResetError('The configured active campus was not found.')

    let admin = await UserModel.findOne({
      campusId: campus._id,
      email,
      role: 'ADMIN',
    }).select('_id email status').lean()
    if (!admin) {
      const campusAdmins = await UserModel.find({
        campusId: campus._id,
        role: 'ADMIN',
      }).select('_id email status').limit(2).lean()
      if (campusAdmins.length === 0) {
        throw new AdminPasswordResetError('No existing Admin account was found for the configured campus.')
      }
      if (campusAdmins.length > 1) {
        throw new AdminPasswordResetError('The configured email did not match, and multiple Admin accounts exist at this campus. Set INITIAL_ADMIN_EMAIL to the intended account.')
      }
      const uniqueCampusAdmin = campusAdmins[0]
      if (!uniqueCampusAdmin) {
        throw new AdminPasswordResetError('No existing Admin account was found for the configured campus.')
      }
      admin = uniqueCampusAdmin
    }

    const emailWillChange = admin.email !== email
    const emailConflict = await UserModel.exists({
      campusId: campus._id,
      email,
      _id: { $ne: admin._id },
    })
    if (emailConflict) {
      throw new AdminPasswordResetError('The configured email belongs to another account at this campus; no account was changed.')
    }

    if (process.argv.includes('--check-only')) {
      console.log(`Reset target verified for campus "${campusSlug}".${emailWillChange ? ' The existing Admin email will be synchronized to INITIAL_ADMIN_EMAIL.' : ''} No records were changed.`)
      return
    }

    const newPassword = await readHidden('New Admin password (minimum 16 characters): ')
    if (newPassword.length < 16) {
      throw new AdminPasswordResetError('The new password must be at least 16 characters.')
    }
    const confirmation = await readHidden('Confirm new Admin password: ')
    if (newPassword !== confirmation) throw new AdminPasswordResetError('The passwords did not match.')

    const passwordHash = await hash(newPassword, 12)
    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        const emailConflictInTransaction = await UserModel.exists({
          campusId: campus._id,
          email,
          _id: { $ne: admin._id },
        }).session(session)
        if (emailConflictInTransaction) {
          throw new AdminPasswordResetError('The configured email belongs to another account at this campus; no account was changed.')
        }
        const result = await UserModel.updateOne(
          { _id: admin._id, campusId: campus._id, role: 'ADMIN' },
          { $set: { passwordHash, ...(emailWillChange ? { email } : {}) } },
          { runValidators: true, session },
        )
        if (result.matchedCount !== 1) {
          throw new AdminPasswordResetError('The existing Admin account changed during reset; no password was updated.')
        }
        await AuthSessionModel.updateMany(
          { campusId: campus._id, userId: admin._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
          { session },
        )
      })
    } finally {
      await session.endSession()
    }

    console.log(`Admin password reset completed.${emailWillChange ? ' The configured email was synchronized on the existing account.' : ''} Existing sessions were revoked; the Admin account was not recreated.`)
  } finally {
    await mongoose.disconnect()
  }
}

void resetAdminPassword().catch((error: unknown) => {
  const message = error instanceof AdminPasswordResetError
    ? error.message
    : 'Password reset failed due to a database or unexpected error; connection details were withheld.'
  console.error(`Admin password reset failed: ${message}`)
  process.exitCode = 1
})

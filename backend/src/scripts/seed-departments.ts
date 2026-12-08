import 'dotenv/config'
import mongoose from 'mongoose'
import { CampusModel } from '../models/campus.model'
import { DepartmentModel } from '../models/department.model'

const suggestedDepartments = [
  { code: 'CSE', name: 'Computer Science and Engineering' },
  { code: 'AIML', name: 'Artificial Intelligence and Machine Learning' },
  { code: 'AIDS', name: 'Artificial Intelligence and Data Science' },
  { code: 'IT', name: 'Information Technology' },
  { code: 'ECE', name: 'Electronics and Communication Engineering' },
  { code: 'EEE', name: 'Electrical and Electronics Engineering' },
  { code: 'MECH', name: 'Mechanical Engineering' },
  { code: 'CIVIL', name: 'Civil Engineering' },
  { code: 'CSBS', name: 'Computer Science and Business Systems' },
] as const

class DepartmentSeedError extends Error {}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
}

function getCampusSlug(): string {
  const flagIndex = process.argv.indexOf('--campus-slug')
  const slug = flagIndex >= 0 ? process.argv[flagIndex + 1]?.trim().toLowerCase() : undefined
  if (!slug || slug.startsWith('--')) {
    throw new DepartmentSeedError('Usage: npm run seed:departments -- --campus-slug <campus-slug>')
  }
  return slug
}

async function seedDepartments(): Promise<void> {
  const mongodbUri = process.env.MONGODB_URI?.trim()
  if (!mongodbUri) throw new DepartmentSeedError('MONGODB_URI must be configured in the backend environment.')
  const slug = getCampusSlug()

  await mongoose.connect(mongodbUri)
  try {
    const campus = await CampusModel.findOne({ slug, isActive: true }).select('_id name slug').lean()
    if (!campus) throw new DepartmentSeedError(`No active campus was found for slug "${slug}".`)

    let created = 0
    let skipped = 0

    for (const candidate of suggestedDepartments) {
      const existing = await DepartmentModel.findOne({
        campusId: campus._id,
        $or: [{ code: candidate.code }, { name: candidate.name }],
      }).select('_id code name').lean()

      if (existing) {
        console.log(`Skipped ${candidate.code}: matching department "${existing.code} - ${existing.name}" already exists; left unchanged.`)
        skipped += 1
        continue
      }

      try {
        await DepartmentModel.create({
          campusId: campus._id,
          ...candidate,
          isActive: false,
        })
        console.log(`Created ${candidate.code} - ${candidate.name} as inactive.`)
        created += 1
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error
        const duplicate = await DepartmentModel.findOne({
          campusId: campus._id,
          $or: [{ code: candidate.code }, { name: candidate.name }],
        }).select('_id').lean()
        if (!duplicate) throw error
        console.log(`Skipped ${candidate.code}: a matching department was created concurrently; existing record left unchanged.`)
        skipped += 1
      }
    }

    console.log(`Department seed complete for ${campus.name}: ${created} created inactive, ${skipped} existing records skipped.`)
  } finally {
    await mongoose.disconnect()
  }
}

void seedDepartments().catch((error: unknown) => {
  const message = error instanceof DepartmentSeedError
    ? error.message
    : 'A database or unexpected error occurred; connection details were withheld.'
  console.error(`Department seed failed: ${message}`)
  process.exitCode = 1
})

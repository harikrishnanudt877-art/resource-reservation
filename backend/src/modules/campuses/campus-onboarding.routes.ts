import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { CampusOnboardingRequestModel } from '../../models/campus-onboarding-request.model'
import { CampusModel } from '../../models/campus.model'
import { validate } from '../../middlewares/validate'
import { HttpError } from '../../utils/http-error'

export const campusOnboardingRouter = Router()

const domainPattern = /^(?=.{1,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i
const requestSchema = z.object({
  collegeName: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z\d]+(?:-[a-z\d]+)*$/).max(80),
  allowedEmailDomains: z.array(z.string().trim().toLowerCase().regex(domainPattern))
    .min(1)
    .max(10)
    .transform((domains) => [...new Set(domains)]),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.email().trim().max(254).toLowerCase(),
}).refine(
  (request) => request.allowedEmailDomains.includes(request.contactEmail.split('@').at(-1) ?? ''),
  { message: 'Contact email must use an allowed institutional domain', path: ['contactEmail'] },
)

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'ONBOARDING_RATE_LIMITED', message: 'Too many onboarding requests. Try again later.' } },
})

campusOnboardingRouter.post('/', requestLimiter, validate({ body: requestSchema }), async (request, response) => {
  const input = requestSchema.parse(request.body)
  if (await CampusModel.exists({ slug: input.slug })) {
    throw new HttpError(409, 'COLLEGE_ALREADY_REGISTERED', 'A college with this URL slug is already registered')
  }
  if (await CampusOnboardingRequestModel.exists({ slug: input.slug, status: 'PENDING' })) {
    throw new HttpError(409, 'ONBOARDING_REQUEST_EXISTS', 'An onboarding request for this college is already pending')
  }

  const onboarding = await CampusOnboardingRequestModel.create({
    ...input,
    status: 'PENDING',
  }).catch((error: unknown) => {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      throw new HttpError(409, 'ONBOARDING_REQUEST_EXISTS', 'An onboarding request for this college is already pending')
    }
    throw error
  })
  response.status(201).json({
    data: {
      id: onboarding._id.toString(),
      status: onboarding.status,
      message: 'Your college request was submitted for platform review.',
    },
  })
})

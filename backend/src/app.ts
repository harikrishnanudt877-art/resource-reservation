import cors from 'cors'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { rateLimit } from 'express-rate-limit'
import { config } from './config/env'
import { errorHandler } from './middlewares/error-handler'
import { notFoundHandler } from './middlewares/not-found'
import { healthRouter } from './modules/health/health.routes'
import { authRouter } from './modules/auth/auth.routes'
import { campusRouter } from './modules/campuses/campus.routes'
import { campusOnboardingRouter } from './modules/campuses/campus-onboarding.routes'
import { campusAdminInvitationRouter } from './modules/auth/campus-admin-invitation.routes'
import { platformRouter } from './modules/platform/platform.routes'
import { approvalRouter } from './modules/approvals/approval.routes'
import { adminRouter } from './modules/admin/admin.routes'
import { resourceRouter } from './modules/resources/resource.routes'
import { reservationRouter } from './modules/reservations/reservation.routes'
import { notificationRouter } from './modules/notifications/notification.routes'
import { dashboardRouter } from './modules/dashboard/dashboard.routes'

export const app = express()
app.set('trust proxy', 1)


app.disable('x-powered-by')
app.use(helmet())
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true)
        return
      }

      if (config.corsOrigins.includes(origin)) {
        callback(null, true)
        return
      }

      callback(new Error('Origin is not allowed by CORS'))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization','X-Requested-With'],
  }),
)
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false, limit: '1mb' }))
app.use(cookieParser())

app.get('/', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.json({
    name: 'CampusSphere API',
    status: 'running',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
})
app.use('/api/health', healthRouter)
// API responses contain campus- and user-specific data. Do not let browsers or
// shared proxies cache authenticated JSON responses across account sessions.
app.use('/api', (_request, response, next) => {
  response.setHeader('Cache-Control', 'private, no-store')
  next()
})
app.use('/api', (_request, response, next) => {
  if (mongoose.connection.readyState !== 1) {
    response.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'The authentication service is temporarily unavailable. Check the database connection and try again.',
      },
    })
    return
  }
  next()
})
app.use('/api/campuses', campusRouter)
app.use('/api/campus-onboarding', campusOnboardingRouter)
app.use('/api/auth', authRouter)
app.use('/api/auth', campusAdminInvitationRouter)
app.use('/api/platform', platformRouter)
app.use('/api/approvals', approvalRouter)
app.use('/api/admin', adminRouter)
app.use('/api/resources', resourceRouter)
app.use('/api/reservations', reservationRouter)
app.use('/api/notifications', notificationRouter)
app.use('/api/dashboard', dashboardRouter)

app.use(notFoundHandler)
app.use(errorHandler)

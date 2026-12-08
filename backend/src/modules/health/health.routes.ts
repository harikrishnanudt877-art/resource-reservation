import { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { validate } from '../../middlewares/validate'

export const healthRouter = Router()

const healthQuerySchema = z.object({
  detail: z.enum(['basic', 'full']).optional(),
})

healthRouter.get('/', validate({ query: healthQuerySchema }), (_request, response) => {
  response.json({
    status: 'ok',
    service: 'CampusSphere API',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
})

import type { ErrorRequestHandler } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'
import { HttpError } from '../utils/http-error'

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  if (error instanceof ZodError) {
    response.status(422).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: error.issues },
    })
    return
  }

  if (error instanceof mongoose.Error.ValidationError) {
    response.status(422).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed' },
    })
    return
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  ) {
    response.status(409).json({
      error: { code: 'DUPLICATE_RECORD', message: 'A record with these details already exists' },
    })
    return
  }

  const knownError = error instanceof HttpError ? error : null
  const statusCode = knownError?.statusCode ?? 500
  const isServerError = statusCode >= 500

  if (isServerError) console.error('Unhandled API error', error)

  response.status(statusCode).json({
    error: {
      code: isServerError ? 'INTERNAL_SERVER_ERROR' : knownError?.code,
      message: isServerError ? 'An unexpected error occurred' : knownError?.message,
      ...(knownError?.details ? { details: knownError.details } : {}),
    },
  })
}

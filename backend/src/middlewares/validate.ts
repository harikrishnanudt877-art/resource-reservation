import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { ZodType } from 'zod'
import { HttpError } from '../utils/http-error'

interface ValidationSchemas {
  body?: ZodType
  query?: ZodType
  params?: ZodType
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (request: Request, _response: Response, next: NextFunction) => {
    const validationTargets = [
      ['body', request.body],
      ['query', request.query],
      ['params', request.params],
    ] as const

    for (const [target, value] of validationTargets) {
      const schema = schemas[target]
      if (!schema) continue

      const result = schema.safeParse(value)
      if (!result.success) {
        next(new HttpError(422, 'VALIDATION_ERROR', 'Request validation failed', result.error.issues))
        return
      }

      if (target === 'body') request.body = result.data
    }

    next()
  }
}

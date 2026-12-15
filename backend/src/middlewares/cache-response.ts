
import type { Request, RequestHandler } from 'express'
import { CacheService } from '../services/cache.service'

interface CacheResponseOptions {
  ttl: number
  keyPrefix: string
  buildKey?: (request: Request) => string
}

export function cacheResponse(
  options: CacheResponseOptions,
): RequestHandler {
  return async (request, response, next) => {
    if (request.method !== 'GET' || !request.auth?.campusId) {
      next()
      return
    }

    const campusId = request.auth.campusId

    const suffix = options.buildKey
      ? options.buildKey(request)
      : request.originalUrl

    const cacheKey = `${options.keyPrefix}:${campusId}:${suffix}`

    try {
      const cached = await CacheService.get<unknown>(cacheKey)

      if (cached !== null) {
        response.setHeader('X-Cache', 'HIT')
        response.json(cached)
        return
      }
    } catch {
      // Continue normally if Redis is unavailable.
    }

    response.setHeader('X-Cache', 'MISS')

    const originalJson = response.json.bind(response)

    response.json = ((body: unknown) => {
      if (response.statusCode >= 200 && response.statusCode < 300) {
        void CacheService.set(cacheKey, body, options.ttl)
      }

      return originalJson(body)
    }) as typeof response.json

    next()
  }
}

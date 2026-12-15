
import { getRedisClient } from '../config/redis'

export class CacheService {
  private static readonly DEFAULT_TTL = 60

  /**
   * Retrieve cached data.
   */
  static async get<T>(key: string): Promise<T | null> {
    const redis = getRedisClient()

    if (!redis || redis.status !== 'ready') {
      return null
    }

    try {
      const cachedValue = await redis.get(key)

      if (!cachedValue) {
        return null
      }

      return JSON.parse(cachedValue) as T
    } catch (error) {
      console.error('Cache GET error:', error)
      return null
    }
  }

  /**
   * Store data with an expiration time.
   */
  static async set(
    key: string,
    value: unknown,
    ttl: number = CacheService.DEFAULT_TTL,
  ): Promise<void> {
    const redis = getRedisClient()

    if (!redis || redis.status !== 'ready') {
      return
    }

    try {
      await redis.set(key, JSON.stringify(value), 'EX', ttl)
    } catch (error) {
      console.error('Cache SET error:', error)
    }
  }

  /**
   * Delete a specific cache entry.
   */
  static async delete(key: string): Promise<void> {
    const redis = getRedisClient()

    if (!redis || redis.status !== 'ready') {
      return
    }

    try {
      await redis.del(key)
    } catch (error) {
      console.error('Cache DELETE error:', error)
    }
  }

  /**
   * Delete cache entries matching a pattern.
   */
  static async deleteByPattern(pattern: string): Promise<void> {
    const redis = getRedisClient()

    if (!redis || redis.status !== 'ready') {
      return
    }

    try {
      let cursor = '0'

      do {
        const [nextCursor, keys] = await redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        )

        cursor = nextCursor

        if (keys.length > 0) {
          await redis.del(...keys)
        }
      } while (cursor !== '0')
    } catch (error) {
      console.error('Cache invalidation error:', error)
    }
  }

  /**
   * Invalidate all resource cache entries for one campus.
   */
  static async invalidateCampusResources(
    campusId: string,
  ): Promise<void> {
    await CacheService.deleteByPattern(`resources:${campusId}:*`)
  }
}

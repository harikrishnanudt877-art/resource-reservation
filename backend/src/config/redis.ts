
import Redis from 'ioredis'
import { config } from './env'

let redis: Redis | null = null

export function getRedisClient(): Redis | null {
  return redis
}

export async function connectRedis(): Promise<void> {
  if (!config.redisUrl) {
    console.log('Redis URL not configured. Caching disabled.')
    return
  }

  const client = new Redis(config.redisUrl, {
    lazyConnect: true,
    connectTimeout: 5000,
    maxRetriesPerRequest: 1,
    retryStrategy(times: number) {
      return Math.min(times * 500, 5000)
    },
  })

  client.on('error', (error: Error) => {
    console.error('Redis connection error:', error.message)
  })

  client.on('connect', () => {
    console.log('Redis connected')
  })

  client.on('close', () => {
    console.warn('Redis connection closed')
  })

  try {
    await client.connect()
    redis = client
  } catch (error) {
    console.error('Redis unavailable. Continuing without cache:', error)
    redis = null
    client.disconnect()
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!redis) return

  const client = redis
  redis = null

  await client.quit()
  console.log('Redis disconnected')
}

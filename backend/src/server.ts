
import { app } from './app'
import { config } from './config/env'
import { connectDatabase, disconnectDatabase } from './config/database'
import { connectRedis, disconnectRedis } from './config/redis'

async function start(): Promise<void> {
  // MongoDB remains mandatory.
  await connectDatabase()

  // Redis is optional. The application can run without caching.
  await connectRedis()

  const server = app.listen(config.port, () => {
    console.log(`CampusSphere API listening on port ${config.port}`)
  })

  let isShuttingDown = false

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) return

    isShuttingDown = true
    console.log(`Received ${signal}; shutting down`)

    server.close(async () => {
      try {
        await disconnectRedis()
      } catch (error) {
        console.error('Redis shutdown error:', error)
      }

      try {
        await disconnectDatabase()
      } catch (error) {
        console.error('MongoDB shutdown error:', error)
      }

      process.exit(0)
    })
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

void start().catch((error: unknown) => {
  console.error('Failed to start CampusSphere API', error)
  process.exit(1)
})

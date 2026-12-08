import { app } from './app'
import { config } from './config/env'
import { connectDatabase, disconnectDatabase } from './config/database'

async function start(): Promise<void> {
  await connectDatabase()

  const server = app.listen(config.port, () => {
    console.log(`CampusSphere API listening on port ${config.port}`)
  })

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}; shutting down`)
    server.close(async () => {
      await disconnectDatabase()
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

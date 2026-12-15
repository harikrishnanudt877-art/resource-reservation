
import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  PORT: z.coerce.number().int().positive().default(5001),

  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),

  REDIS_URL: z.string().trim().url('REDIS_URL must be a valid URL').optional(),

  CORS_ORIGINS: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),

  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  throw new Error(
    `Invalid environment configuration: ${z.prettifyError(parsed.error)}`,
  )
}

const env = parsed.data

export const config = {
  nodeEnv: env.NODE_ENV,

  port: env.PORT,

  mongodbUri: env.MONGODB_URI,

  redisUrl: env.REDIS_URL,

  jwtAccessSecret: env.JWT_ACCESS_SECRET,

  jwtRefreshSecret: env.JWT_REFRESH_SECRET,

  corsOrigins: env.CORS_ORIGINS
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean) ?? [],
}

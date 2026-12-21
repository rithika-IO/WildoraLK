import { createApp } from './app.ts'
import { loadEnv, type Env } from './config/env.ts'
import { createDb } from './db/client.ts'
import { createPool } from './db/pool.ts'
import { createLogger } from './lib/logger.ts'
import { createAccessTokens } from './modules/auth/accessTokens.ts'
import { createAuthService } from './modules/auth/auth.service.ts'
import { createRefreshTokensRepository } from './modules/auth/refreshTokens.repository.ts'
import { createDriverAuthService } from './modules/driverAuth/driverAuth.service.ts'
import { createDriversRepository } from './modules/driverAuth/drivers.repository.ts'
import { createLoginCodesRepository } from './modules/driverAuth/loginCodes.repository.ts'
import { createLogSmsSender } from './modules/driverAuth/sms.ts'
import { deriveKey } from './lib/secureRandom.ts'
import { createUsersRepository } from './modules/users/users.repository.ts'

// Entry point: the only file that reads real configuration and opens real connections.
let env: Env
try {
  env = loadEnv()
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}

const logger = createLogger(env.LOG_LEVEL, env.NODE_ENV === 'development')
const pool = createPool(env.DATABASE_URL)

// Without this listener, a dropped idle connection would crash the whole process.
pool.on('error', (error) => logger.error({ err: error }, 'Unexpected database pool error'))

// Composition root: the one place where every repository and service is created and wired.
const db = createDb(pool)
const accessTokens = createAccessTokens(env.JWT_SECRET)
const users = createUsersRepository(db)
const authService = createAuthService({
  accessTokens,
  refreshTokens: createRefreshTokensRepository(db),
  users,
  logger,
})
const driverAuthService = createDriverAuthService({
  drivers: createDriversRepository(db),
  users,
  loginCodes: createLoginCodesRepository(db),
  // Codes are printed in the terminal during development; never in production.
  sms: createLogSmsSender(logger, env.NODE_ENV !== 'production'),
  authService,
  codeKey: deriveKey(env.JWT_SECRET, 'login-codes'),
  logger,
})

const app = createApp({
  db: pool,
  logger,
  corsOrigins: env.CORS_ORIGINS,
  enableDocs: env.NODE_ENV !== 'production',
  auth: { authService, accessTokens, secureCookies: env.NODE_ENV === 'production' },
  driverAuth: { driverAuthService, accessTokens },
  trustProxyHops: env.TRUST_PROXY_HOPS,
})

const server = app.listen(env.API_PORT, (error?: Error) => {
  if (error) {
    logger.fatal({ err: error }, 'API failed to start')
    process.exit(1)
  }
  logger.info(`API listening on http://localhost:${env.API_PORT} (docs at /docs)`)
})

/** Stop accepting requests, let in-flight ones finish, then close database connections. */
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down')
  server.close(() => {
    pool.end().then(
      () => process.exit(0),
      () => process.exit(1),
    )
  })
  // If something hangs, force exit after 10 s rather than waiting forever.
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT')) // Ctrl+C in the terminal
process.on('SIGTERM', () => shutdown('SIGTERM')) // sent by Railway when redeploying

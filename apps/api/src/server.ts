import { createApp } from './app.ts'
import { loadEnv, type Env } from './config/env.ts'
import { createDb } from './db/client.ts'
import { createPool } from './db/pool.ts'
import { createLogger } from './lib/logger.ts'
import { createServices } from './services.ts'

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

// Composition root: every repository and service is created and wired in services.ts.
const db = createDb(pool)
const services = createServices(db, env, logger)
const { accessTokens, authService, driverAuthService, passwordAuthService } = services
const secureCookies = env.NODE_ENV === 'production'

const app = createApp({
  db: pool,
  logger,
  corsOrigins: env.CORS_ORIGINS,
  enableDocs: env.NODE_ENV !== 'production',
  auth: { authService, accessTokens, secureCookies },
  driverAuth: { driverAuthService, accessTokens },
  passwordAuth: { passwordAuthService, secureCookies },
  licences: { licencesService: services.licencesService, accessTokens },
  sessions: { sessionsService: services.sessionsService, accessTokens },
  rules: { rulesService: services.rulesService, accessTokens },
  records: { recordsService: services.recordsService, accessTokens },
  parkPack: {
    parkPackService: services.parkPackService,
    accessTokens,
    findLicenceStatus: services.sessionsService.findLicenceStatus,
  },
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

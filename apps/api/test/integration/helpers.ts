import { pino } from 'pino'
import { createApp } from '../../src/app.ts'
import { loadEnv } from '../../src/config/env.ts'
import { createDb } from '../../src/db/client.ts'
import { createPool } from '../../src/db/pool.ts'
import { createServices } from '../../src/services.ts'

/**
 * Builds the real app against the real database, wired by the same createServices() as
 * server.ts. Integration tests rely on the seed data (npm run db:seed).
 */
export function buildRealApp() {
  const env = loadEnv()
  const pool = createPool(env.DATABASE_URL)
  const db = createDb(pool)
  const logger = pino({ level: 'silent' })

  // Texts go into this array instead of to a phone, so tests can read the codes.
  const outbox: { phone: string; message: string }[] = []
  const services = createServices(db, env, logger, {
    sms: {
      async send(phone, message) {
        outbox.push({ phone, message })
      },
    },
  })
  const { accessTokens, authService, driverAuthService, passwordAuthService, licencesService } =
    services

  const app = createApp({
    db: pool,
    logger,
    corsOrigins: ['http://localhost:5173'],
    auth: { authService, accessTokens, secureCookies: false },
    // Every test request comes from one IP, so the per-IP limits are off here (unit-tested).
    driverAuth: { driverAuthService, accessTokens, rateLimits: false },
    passwordAuth: { passwordAuthService, secureCookies: false, rateLimits: false },
    licences: { licencesService, accessTokens },
    sessions: { sessionsService: services.sessionsService, accessTokens },
    rules: { rulesService: services.rulesService, accessTokens },
    records: { recordsService: services.recordsService, accessTokens },
    parkPack: {
      parkPackService: services.parkPackService,
      accessTokens,
      findLicenceStatus: services.sessionsService.findLicenceStatus,
    },
  })

  /** The 6-digit code in the newest text to this number. */
  function lastCodeFor(phone: string): string {
    const code = /\d{6}/.exec(outbox.filter((m) => m.phone === phone).at(-1)?.message ?? '')?.[0]
    if (!code) throw new Error(`No code was texted to ${phone}`)
    return code
  }

  /** An Authorization header value for any seeded or newly created user. */
  async function bearerFor(userId: string): Promise<string> {
    const user = await services.users.findById(userId)
    if (!user) throw new Error('User missing: run npm run db:seed')
    return `Bearer ${(await authService.issueSession(user)).session.accessToken}`
  }

  return {
    app,
    pool,
    db,
    authService,
    passwordAuthService,
    users: services.users,
    outbox,
    lastCodeFor,
    bearerFor,
  }
}

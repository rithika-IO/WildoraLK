import { pino } from 'pino'
import { createApp } from '../../src/app.ts'
import { loadEnv } from '../../src/config/env.ts'
import { createDb } from '../../src/db/client.ts'
import { createPool } from '../../src/db/pool.ts'
import { createAccessTokens } from '../../src/modules/auth/accessTokens.ts'
import { createAuthService } from '../../src/modules/auth/auth.service.ts'
import { createRefreshTokensRepository } from '../../src/modules/auth/refreshTokens.repository.ts'
import { createUsersRepository } from '../../src/modules/users/users.repository.ts'
import { deriveKey } from '../../src/lib/secureRandom.ts'
import { createDriverAuthService } from '../../src/modules/driverAuth/driverAuth.service.ts'
import { createDriversRepository } from '../../src/modules/driverAuth/drivers.repository.ts'
import { createLoginCodesRepository } from '../../src/modules/driverAuth/loginCodes.repository.ts'

/**
 * Builds the real app against the real database, exactly as server.ts does.
 * Integration tests rely on the seed data (npm run db:seed).
 */
export function buildRealApp() {
  const env = loadEnv()
  const pool = createPool(env.DATABASE_URL)
  const db = createDb(pool)
  const logger = pino({ level: 'silent' })
  const accessTokens = createAccessTokens(env.JWT_SECRET)
  const users = createUsersRepository(db)
  const authService = createAuthService({
    accessTokens,
    refreshTokens: createRefreshTokensRepository(db),
    users,
    logger,
  })
  // Texts go into this array instead of to a phone, so tests can read the codes.
  const outbox: { phone: string; message: string }[] = []
  const driverAuthService = createDriverAuthService({
    drivers: createDriversRepository(db),
    users,
    loginCodes: createLoginCodesRepository(db),
    sms: {
      async send(phone, message) {
        outbox.push({ phone, message })
      },
    },
    authService,
    codeKey: deriveKey(env.JWT_SECRET, 'login-codes'),
    logger,
  })
  const app = createApp({
    db: pool,
    logger,
    corsOrigins: ['http://localhost:5173'],
    auth: { authService, accessTokens, secureCookies: false },
    // Every test request comes from one IP, so the per-IP limits are off here (unit-tested).
    driverAuth: { driverAuthService, accessTokens, rateLimits: false },
  })

  /** The 6-digit code in the newest text to this number. */
  function lastCodeFor(phone: string): string {
    const code = /\d{6}/.exec(outbox.filter((m) => m.phone === phone).at(-1)?.message ?? '')?.[0]
    if (!code) throw new Error(`No code was texted to ${phone}`)
    return code
  }

  return { app, pool, db, authService, users, lastCodeFor }
}

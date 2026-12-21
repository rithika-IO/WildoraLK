import { pino } from 'pino'
import { createApp } from '../../src/app.ts'
import { loadEnv } from '../../src/config/env.ts'
import { createDb } from '../../src/db/client.ts'
import { createPool } from '../../src/db/pool.ts'
import { createAccessTokens } from '../../src/modules/auth/accessTokens.ts'
import { createAuthService } from '../../src/modules/auth/auth.service.ts'
import { createRefreshTokensRepository } from '../../src/modules/auth/refreshTokens.repository.ts'
import { createUsersRepository } from '../../src/modules/users/users.repository.ts'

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
  const app = createApp({
    db: pool,
    logger,
    corsOrigins: ['http://localhost:5173'],
    auth: { authService, accessTokens, secureCookies: false },
  })
  return { app, pool, db, authService, users }
}

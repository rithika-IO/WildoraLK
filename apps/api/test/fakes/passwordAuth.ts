import type { AuthUser } from '@wildoralk/shared'
import { pino } from 'pino'
import { createAccessTokens } from '../../src/modules/auth/accessTokens.ts'
import { createAuthService } from '../../src/modules/auth/auth.service.ts'
import type { AccountsRepository } from '../../src/modules/passwordAuth/accounts.repository.ts'
import { createPasswordAuthService } from '../../src/modules/passwordAuth/passwordAuth.service.ts'
import type { UsersRepository } from '../../src/modules/users/users.repository.ts'
import { createFakeRefreshTokens } from './auth.ts'

/**
 * In-memory accounts plus a FAKE password hash ("hashed:" + password), so tests run in
 * milliseconds. Real Argon2 is tested separately in password.test.ts.
 */
export function passwordAuthWorld() {
  const rows: { user: AuthUser; passwordHash: string | null }[] = []
  const audit: { actorId: string | null; action: string; targetId: string }[] = []
  const verifyCalls: string[] = []
  let next = 1

  const accounts: AccountsRepository = {
    async findByEmail(email) {
      return rows.find((r) => r.user.email === email) ?? null
    },
    async create({ role, fullName, email, passwordHash }) {
      if (rows.some((r) => r.user.email === email)) {
        throw Object.assign(new Error('Failed query'), {
          cause: { code: '23505', constraint: 'users_email_unique' },
        })
      }
      const user: AuthUser = { userId: `user-${next++}`, role, fullName, email, phone: null }
      rows.push({ user, passwordHash })
      return user
    },
    async audit(entry) {
      audit.push(entry)
    },
  }
  const users: UsersRepository = {
    async findById(id) {
      return rows.find((r) => r.user.userId === id)?.user ?? null
    },
    async findDriverProfile() {
      return null
    },
  }
  const logger = pino({ level: 'silent' })
  const authService = createAuthService({
    accessTokens: createAccessTokens('unit-test-secret-at-least-32-characters!!'),
    refreshTokens: createFakeRefreshTokens().refreshTokens,
    users,
    logger,
  })
  const service = createPasswordAuthService({
    accounts,
    authService,
    logger,
    hash: async (password) => `hashed:${password}`,
    verify: async (hash, password) => {
      verifyCalls.push(hash)
      return hash === `hashed:${password}`
    },
  })

  /** A driver row as the seed creates it: an email but no password. */
  function addDriverWithEmail(email: string) {
    rows.push({
      user: {
        userId: `user-${next++}`,
        role: 'driver',
        fullName: 'D',
        email,
        phone: '+94770000009',
      },
      passwordHash: null,
    })
  }

  return { service, rows, audit, verifyCalls, addDriverWithEmail }
}

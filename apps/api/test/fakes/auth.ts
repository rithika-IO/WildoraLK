import { pino } from 'pino'
import { createAccessTokens } from '../../src/modules/auth/accessTokens.ts'
import { createAuthService } from '../../src/modules/auth/auth.service.ts'
import type { RefreshTokensRepository } from '../../src/modules/auth/refreshTokens.repository.ts'
import type { UsersRepository } from '../../src/modules/users/users.repository.ts'

/** In-memory fakes for the auth repositories, shared by the auth unit tests. */
// "Now" for the fakes is the real current time (to the second). A fixed date would make
// access tokens signed in tests look expired once the real clock passes it.
export const NOW = new Date(Math.floor(Date.now() / 1000) * 1000)
export const visitor = {
  userId: 'user-visitor',
  role: 'visitor' as const,
  fullName: 'Visitor',
  email: 'v@x.test',
  phone: null,
}
export const driver = {
  ...visitor,
  userId: 'user-driver',
  role: 'driver' as const,
  phone: '+94770000002',
}

export interface RefreshRow {
  tokenId: string
  userId: string
  tokenHash: string
  expiresAt: Date
  revokedAt: Date | null
  replacedBy: string | null
  createdAt: Date
}

/** In-memory refresh-token table. `rows` is exposed so tests can inspect what was stored. */
export function createFakeRefreshTokens(options: { loseRace?: boolean } = {}) {
  const rows: RefreshRow[] = []
  let next = 1
  const refreshTokens: RefreshTokensRepository = {
    async insert(row) {
      const tokenId = `t${next++}`
      rows.push({ ...row, tokenId, revokedAt: null, replacedBy: null, createdAt: NOW })
      return { tokenId }
    },
    async findByHash(hash) {
      return rows.find((r) => r.tokenHash === hash) ?? null
    },
    async rotate(oldId, row) {
      if (options.loseRace) return null
      const old = rows.find((r) => r.tokenId === oldId)
      const created = await refreshTokens.insert(row)
      if (old) Object.assign(old, { revokedAt: NOW, replacedBy: created.tokenId })
      return created
    },
    async revoke(id) {
      const row = rows.find((r) => r.tokenId === id)
      if (row && !row.revokedAt) row.revokedAt = NOW
    },
    async revokeAllForUser(userId) {
      for (const row of rows) if (row.userId === userId && !row.revokedAt) row.revokedAt = NOW
    },
  }
  return { refreshTokens, rows }
}

export function fakes(options: { loseRace?: boolean } = {}) {
  const { refreshTokens, rows } = createFakeRefreshTokens(options)
  const users: UsersRepository = {
    async findById(id) {
      return [visitor, driver].find((u) => u.userId === id) ?? null
    },
    async findDriverProfile(id) {
      return id === driver.userId
        ? {
            driverId: 'drv-1',
            licenceNo: 'DEMO-LIC-1',
            jeepPermitNo: 'DEMO-VP-1',
            licenceStatus: 'pending' as const,
            statusReason: null,
            licenceExpiry: null,
            jeepRegNo: null,
            operatorName: null,
            conductScore: 100,
          }
        : null
    },
  }
  const service = createAuthService({
    accessTokens: createAccessTokens('unit-test-secret-at-least-32-characters!!'),
    refreshTokens,
    users,
    logger: pino({ level: 'silent' }),
    now: () => NOW,
  })
  return {
    service,
    rows,
    accessTokens: createAccessTokens('unit-test-secret-at-least-32-characters!!'),
  }
}

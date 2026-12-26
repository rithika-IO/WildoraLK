import type { AuthUser, LicenceStatus } from '@wildoralk/shared'
import { pino } from 'pino'
import { createAccessTokens } from '../../src/modules/auth/accessTokens.ts'
import { createAuthService } from '../../src/modules/auth/auth.service.ts'
import { createDriverAuthService } from '../../src/modules/driverAuth/driverAuth.service.ts'
import type { DriversRepository } from '../../src/modules/driverAuth/drivers.repository.ts'
import type {
  LoginCodesRepository,
  StoredCode,
} from '../../src/modules/driverAuth/loginCodes.repository.ts'
import type { UsersRepository } from '../../src/modules/users/users.repository.ts'
import { deriveKey } from '../../src/lib/secureRandom.ts'
import { createFakeRefreshTokens } from './auth.ts'

interface Profile {
  driverId: string
  userId: string
  licenceNo: string
  jeepPermitNo: string | null
  licenceStatus: LicenceStatus
  statusReason: string | null
}

/**
 * A whole in-memory "database" for the driver sign-in service, plus a clock the test can move
 * forward and an SMS outbox the test can read codes from.
 */
export function driverAuthWorld() {
  let clock = new Date('2026-12-22T04:00:00Z')
  const accounts: AuthUser[] = []
  const profiles: Profile[] = []
  const codes: (StoredCode & { phone: string })[] = []
  const outbox: { phone: string; message: string }[] = []
  let next = 1
  /** Set to make the next createPendingDriver fail like a lost race on a UNIQUE constraint. */
  const failNextInsertWith: { constraint: string | null } = { constraint: null }

  const drivers: DriversRepository = {
    async phoneInUse(phone) {
      return accounts.some((a) => a.phone === phone)
    },
    async licenceInUse(licenceNo, exceptUserId) {
      return profiles.some((p) => p.licenceNo === licenceNo && p.userId !== exceptUserId)
    },
    async createPendingDriver(driver) {
      if (failNextInsertWith.constraint) {
        const constraint = failNextInsertWith.constraint
        failNextInsertWith.constraint = null
        throw Object.assign(new Error('Failed query'), { cause: { code: '23505', constraint } })
      }
      const user: AuthUser = {
        userId: `user-${next++}`,
        role: 'driver',
        fullName: driver.fullName,
        email: null,
        phone: driver.phone,
      }
      accounts.push(user)
      profiles.push({
        driverId: `drv-${next++}`,
        userId: user.userId,
        licenceNo: driver.licenceNo,
        jeepPermitNo: driver.jeepPermitNo,
        licenceStatus: 'pending',
        statusReason: null,
      })
      return user
    },
    async findDriverUserByPhone(phone) {
      return accounts.find((a) => a.phone === phone && a.role === 'driver') ?? null
    },
    async resubmit(userId, _previous, details) {
      const profile = profiles.find((p) => p.userId === userId)
      if (!profile) return false
      Object.assign(profile, details, { licenceStatus: 'pending', statusReason: null })
      return true
    },
  }

  const users: UsersRepository = {
    async findById(userId) {
      return accounts.find((a) => a.userId === userId) ?? null
    },
    async findDriverProfile(userId) {
      const profile = profiles.find((p) => p.userId === userId)
      if (!profile) return null
      return {
        driverId: profile.driverId,
        licenceNo: profile.licenceNo,
        jeepPermitNo: profile.jeepPermitNo,
        licenceStatus: profile.licenceStatus,
        statusReason: profile.statusReason,
        licenceExpiry: null,
        jeepRegNo: null,
        operatorName: null,
        conductScore: 100,
      }
    },
  }

  const loginCodes: LoginCodesRepository = {
    async insert(row) {
      codes.push({ ...row, codeId: `code-${next++}`, attempts: 0, consumedAt: null })
    },
    async findLatest(phone) {
      const mine = codes.filter((c) => c.phone === phone)
      return mine.at(-1) ?? null
    },
    async countSince(phone, since) {
      return codes.filter((c) => c.phone === phone && c.createdAt >= since).length
    },
    async recordWrongAttempt(codeId, max) {
      const code = codes.find((c) => c.codeId === codeId)
      if (!code || code.consumedAt || code.attempts >= max) return null
      code.attempts += 1
      return code.attempts
    },
    async consume(codeId, at, max) {
      const code = codes.find((c) => c.codeId === codeId)
      if (!code || code.consumedAt || code.attempts >= max) return false
      code.consumedAt = at
      return true
    },
  }

  const now = () => clock
  const logger = pino({ level: 'silent' })
  const { refreshTokens } = createFakeRefreshTokens()
  const authService = createAuthService({
    accessTokens: createAccessTokens('unit-test-secret-at-least-32-characters!!'),
    refreshTokens,
    users,
    logger,
    now,
  })
  const service = createDriverAuthService({
    drivers,
    users,
    loginCodes,
    sms: {
      async send(phone, message) {
        outbox.push({ phone, message })
      },
    },
    authService,
    codeKey: deriveKey('unit-test-secret-at-least-32-characters!!', 'login-codes'),
    logger,
    now,
  })

  return {
    service,
    accounts,
    profiles,
    codes,
    outbox,
    failNextInsertWith,
    /** Moves the fake clock forward. */
    advance(seconds: number) {
      clock = new Date(clock.getTime() + seconds * 1000)
    },
    /** The 6-digit code in the newest SMS to this number. */
    lastCodeFor(phone: string): string {
      const sms = outbox.filter((m) => m.phone === phone).at(-1)
      const code = /\d{6}/.exec(sms?.message ?? '')?.[0]
      if (!code) throw new Error(`No code was texted to ${phone}`)
      return code
    },
  }
}

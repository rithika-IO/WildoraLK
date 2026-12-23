import type { CodeSentResponse, MeResponse } from '@wildoralk/shared'
import type { Logger } from 'pino'
import { uniqueViolation } from '../../db/errors.ts'
import { AppError, conflict, notFound } from '../../lib/errors.ts'
import { generateNumericCode, hmacSha256, safeEqualHex } from '../../lib/secureRandom.ts'
import type { AuthService, IssuedSession } from '../auth/auth.service.ts'
import type { UsersRepository } from '../users/users.repository.ts'
import type { DriversRepository, NewDriver } from './drivers.repository.ts'
import type { LoginCodesRepository } from './loginCodes.repository.ts'
import type { SmsSender } from '../../lib/sms.ts'

/** The numbers behind the sign-in code rules. Shown to the team in one place on purpose. */
export const CODE_RULES = {
  ttlSeconds: 5 * 60, // a code works for 5 minutes
  resendAfterSeconds: 45, // "Resend code" unlocks after 45 s (D-02b)
  maxAttempts: 5, // wrong guesses before the code stops working
  maxPerHour: 5, // codes per number per hour, to limit SMS cost and abuse
} as const

export interface DriverAuthServiceDeps {
  drivers: DriversRepository
  users: UsersRepository
  loginCodes: LoginCodesRepository
  sms: SmsSender
  authService: AuthService
  /** Secret key for hashing codes (derived from JWT_SECRET in server.ts). */
  codeKey: Buffer
  logger: Logger
  now?: () => Date
}

const licenceTaken = () =>
  new AppError(409, 'LICENCE_TAKEN', 'This licence is already registered. Try logging in instead.')
const phoneTaken = () =>
  new AppError(
    409,
    'PHONE_TAKEN',
    'This phone number already has an account. Try logging in instead.',
  )
const alreadyDecided = () =>
  conflict('Your licence has already been decided. Contact the WildoraLK team.')
const codeExpired = (message = 'This code has expired. Ask for a new code.') =>
  new AppError(400, 'CODE_EXPIRED', message)

export function createDriverAuthService(deps: DriverAuthServiceDeps) {
  const { drivers, users, loginCodes, sms, authService, codeKey, logger } = deps
  const now = deps.now ?? (() => new Date())

  const addSeconds = (date: Date, seconds: number) => new Date(date.getTime() + seconds * 1000)
  /** The code is hashed together with the phone, so a code is only valid for its own number. */
  const hashCode = (phone: string, code: string) => hmacSha256(codeKey, `${phone}:${code}`)

  function sentResponse(phone: string, resendAvailableAt: Date): CodeSentResponse {
    return {
      phone,
      resendAvailableAt: resendAvailableAt.toISOString(),
      codeTtlSeconds: CODE_RULES.ttlSeconds,
    }
  }

  /**
   * Creates and texts a new code, unless the resend wait or the hourly limit says not yet.
   * Either way the caller gets the same kind of answer, so it reveals nothing.
   */
  async function sendCode(phone: string): Promise<CodeSentResponse> {
    const current = now()
    const latest = await loginCodes.findLatest(phone)
    if (latest) {
      const resendAt = addSeconds(latest.createdAt, CODE_RULES.resendAfterSeconds)
      if (resendAt > current) return sentResponse(phone, resendAt)
    }
    const lastHour = await loginCodes.countSince(phone, addSeconds(current, -3600))
    if (lastHour >= CODE_RULES.maxPerHour) {
      logger.warn({ phone }, 'Hourly sign-in code limit reached; no SMS sent')
      return sentResponse(phone, addSeconds(current, CODE_RULES.resendAfterSeconds))
    }

    const code = generateNumericCode()
    await loginCodes.insert({
      phone,
      codeHash: hashCode(phone, code),
      expiresAt: addSeconds(current, CODE_RULES.ttlSeconds),
      createdAt: current,
    })
    await sms.send(phone, `Your WildoraLK code is ${code}. It expires in 5 minutes.`)
    return sentResponse(phone, addSeconds(current, CODE_RULES.resendAfterSeconds))
  }

  return {
    /**
     * US01 criterion 1: create the account as "pending" and text a code so the driver can
     * confirm the phone is theirs and sign straight in to see their status (D-03).
     * Input is already validated and normalised by the shared Zod schema.
     */
    async register(driver: NewDriver): Promise<CodeSentResponse> {
      // Friendly checks first, for clear messages (TC102)...
      if (await drivers.licenceInUse(driver.licenceNo)) throw licenceTaken()
      if (await drivers.phoneInUse(driver.phone)) throw phoneTaken()
      try {
        await drivers.createPendingDriver(driver)
      } catch (error) {
        // ...and the database's UNIQUE constraints as the real guarantee. Two people sending
        // the same licence at the same moment both pass the check above; only one insert wins.
        const constraint = uniqueViolation(error)
        if (constraint === 'driver_profiles_licence_no_unique') throw licenceTaken()
        if (constraint === 'users_phone_unique') throw phoneTaken()
        throw error
      }
      logger.info({ phone: driver.phone }, 'Driver registered; licence pending')
      return sendCode(driver.phone)
    },

    /** D-02. Unknown numbers get the same answer and no SMS (no account enumeration). */
    async requestCode(phone: string): Promise<CodeSentResponse> {
      const driver = await drivers.findDriverUserByPhone(phone)
      if (!driver) {
        logger.info({ phone }, 'Code requested for a number with no driver account')
        return sentResponse(phone, addSeconds(now(), CODE_RULES.resendAfterSeconds))
      }
      return sendCode(phone)
    },

    /** D-02b. A correct code starts a session; wrong codes count towards the lock. */
    async verifyCode(phone: string, code: string): Promise<IssuedSession> {
      const latest = await loginCodes.findLatest(phone)
      if (
        !latest ||
        latest.consumedAt ||
        latest.expiresAt <= now() ||
        latest.attempts >= CODE_RULES.maxAttempts
      ) {
        throw codeExpired()
      }

      if (!safeEqualHex(hashCode(phone, code), latest.codeHash)) {
        const attempts = await loginCodes.recordWrongAttempt(latest.codeId, CODE_RULES.maxAttempts)
        const left = attempts === null ? 0 : CODE_RULES.maxAttempts - attempts
        if (left <= 0) throw codeExpired('Too many wrong codes. Ask for a new code.')
        throw new AppError(
          400,
          'CODE_INVALID',
          `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
        )
      }

      // Only one request can use a code, even if the same correct code arrives twice at once.
      if (!(await loginCodes.consume(latest.codeId, now(), CODE_RULES.maxAttempts))) {
        throw codeExpired()
      }
      const user = await drivers.findDriverUserByPhone(phone)
      if (!user) throw codeExpired() // account removed after the code was sent
      return authService.issueSession(user)
    },

    /**
     * US01 alternate flow: correct the licence details while pending (D-03 "Edit details"),
     * or resubmit after a rejection. Approved or suspended drivers cannot change them here.
     */
    async resubmitLicence(
      userId: string,
      details: { licenceNo: string; jeepPermitNo: string },
    ): Promise<MeResponse> {
      const profile = await users.findDriverProfile(userId)
      if (!profile) throw notFound('Driver profile not found.')
      if (profile.licenceStatus !== 'pending' && profile.licenceStatus !== 'rejected') {
        throw alreadyDecided()
      }
      if (await drivers.licenceInUse(details.licenceNo, userId)) throw licenceTaken()
      try {
        if (!(await drivers.resubmit(userId, profile, details))) throw alreadyDecided()
      } catch (error) {
        if (uniqueViolation(error) === 'driver_profiles_licence_no_unique') throw licenceTaken()
        throw error
      }
      return authService.me(userId)
    },
  }
}

export type DriverAuthService = ReturnType<typeof createDriverAuthService>

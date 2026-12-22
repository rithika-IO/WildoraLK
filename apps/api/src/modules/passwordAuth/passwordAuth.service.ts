import type { AuthUser, UserRole } from '@wildoralk/shared'
import type { Logger } from 'pino'
import { uniqueViolation } from '../../db/errors.ts'
import { AppError } from '../../lib/errors.ts'
import { hashPassword, verifyPassword } from '../../lib/password.ts'
import type { AuthService, IssuedSession } from '../auth/auth.service.ts'
import type { AccountsRepository } from './accounts.repository.ts'

export interface PasswordAuthServiceDeps {
  accounts: AccountsRepository
  authService: AuthService
  logger: Logger
  /** Replaceable in tests, because real Argon2 is slow on purpose. */
  hash?: (password: string) => Promise<string>
  verify?: (hash: string, password: string) => Promise<boolean>
}

const emailTaken = () =>
  new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Try signing in.')
// One message for "no such email" AND "wrong password": the answer must not reveal which
// emails have accounts.
const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')

export function createPasswordAuthService({
  accounts,
  authService,
  logger,
  hash = hashPassword,
  verify = verifyPassword,
}: PasswordAuthServiceDeps) {
  // When the email is unknown we still run one Argon2 check against this throwaway hash, so a
  // wrong email takes as long as a wrong password. Otherwise response time leaks which emails
  // exist. Created once, on first use.
  let dummyHash: Promise<string> | null = null
  const getDummyHash = () => (dummyHash ??= hash('no-account-has-this-password-wildoralk'))

  async function createAccount(
    role: 'visitor' | 'admin',
    fullName: string,
    email: string,
    password: string,
  ) {
    try {
      return await accounts.create({ role, fullName, email, passwordHash: await hash(password) })
    } catch (error) {
      if (uniqueViolation(error) === 'users_email_unique') throw emailTaken()
      throw error
    }
  }

  /** Checks the password and the role. Every failure looks identical to the caller. */
  async function checkCredentials(
    email: string,
    password: string,
    role: UserRole,
  ): Promise<AuthUser> {
    const found = await accounts.findByEmail(email)
    if (!found?.passwordHash) {
      await verify(await getDummyHash(), password).catch(() => false)
      throw invalidCredentials()
    }
    const passwordOk = await verify(found.passwordHash, password)
    // A visitor's correct password must not open the admin console (and the other way round).
    if (!passwordOk || found.user.role !== role) throw invalidCredentials()
    return found.user
  }

  return {
    /** V-01: create a visitor and sign them straight in. Input is validated by Zod already. */
    async registerVisitor(input: {
      fullName: string
      email: string
      password: string
    }): Promise<IssuedSession> {
      const user = await createAccount('visitor', input.fullName, input.email, input.password)
      logger.info({ userId: user.userId }, 'Visitor registered')
      return authService.issueSession(user)
    },

    /** V-02 */
    async loginVisitor(email: string, password: string): Promise<IssuedSession> {
      return authService.issueSession(await checkCredentials(email, password, 'visitor'))
    },

    /** Admin console sign-in. Successes go to the audit log; failures to the security log. */
    async loginAdmin(email: string, password: string): Promise<IssuedSession> {
      let admin: AuthUser
      try {
        admin = await checkCredentials(email, password, 'admin')
      } catch (error) {
        logger.warn({ email }, 'Failed admin sign-in')
        throw error
      }
      await accounts.audit({ actorId: admin.userId, action: 'admin.login', targetId: admin.userId })
      return authService.issueSession(admin)
    },

    /** Used by `npm run admin:create`. There is no sign-up page for admins, by design. */
    async createAdmin(input: {
      fullName: string
      email: string
      password: string
    }): Promise<AuthUser> {
      const admin = await createAccount('admin', input.fullName, input.email, input.password)
      await accounts.audit({ actorId: null, action: 'admin.created', targetId: admin.userId })
      return admin
    },
  }
}

export type PasswordAuthService = ReturnType<typeof createPasswordAuthService>

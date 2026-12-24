import type { Logger } from 'pino'
import type { Env } from './config/env.ts'
import type { Database } from './db/client.ts'
import { deriveKey } from './lib/secureRandom.ts'
import { createAccessTokens } from './modules/auth/accessTokens.ts'
import { createAuthService } from './modules/auth/auth.service.ts'
import { createRefreshTokensRepository } from './modules/auth/refreshTokens.repository.ts'
import { createDriverAuthService } from './modules/driverAuth/driverAuth.service.ts'
import { createDriversRepository } from './modules/driverAuth/drivers.repository.ts'
import { createLoginCodesRepository } from './modules/driverAuth/loginCodes.repository.ts'
import { createLogSmsSender, type SmsSender } from './lib/sms.ts'
import { createLicencesRepository } from './modules/licences/licences.repository.ts'
import { createLicencesService } from './modules/licences/licences.service.ts'
import { createAccountsRepository } from './modules/passwordAuth/accounts.repository.ts'
import { createPasswordAuthService } from './modules/passwordAuth/passwordAuth.service.ts'
import { createParkPackRepository } from './modules/parkPack/parkPack.repository.ts'
import { createParkPackService } from './modules/parkPack/parkPack.service.ts'
import { createRecordsRepository } from './modules/records/records.repository.ts'
import { createRecordsService } from './modules/records/records.service.ts'
import { createRulesRepository } from './modules/rules/rules.repository.ts'
import { createRulesService } from './modules/rules/rules.service.ts'
import { createSessionsRepository } from './modules/sessions/sessions.repository.ts'
import { createSessionsService } from './modules/sessions/sessions.service.ts'
import { createUsersRepository } from './modules/users/users.repository.ts'

/**
 * Creates every repository and service and wires them together: the "composition root".
 * The server, the integration tests and the admin CLI all call this one function, so they
 * can never be wired differently by accident.
 */
export function createServices(
  db: Database,
  env: Pick<Env, 'JWT_SECRET' | 'NODE_ENV'>,
  logger: Logger,
  overrides: { sms?: SmsSender } = {},
) {
  // Texts are printed in the terminal during development; never in production.
  const sms = overrides.sms ?? createLogSmsSender(logger, env.NODE_ENV !== 'production')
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
    sms,
    authService,
    codeKey: deriveKey(env.JWT_SECRET, 'login-codes'),
    logger,
  })
  const passwordAuthService = createPasswordAuthService({
    accounts: createAccountsRepository(db),
    authService,
    logger,
  })
  const licencesService = createLicencesService({
    licences: createLicencesRepository(db),
    sms,
    logger,
  })
  const parkPackService = createParkPackService({ packs: createParkPackRepository(db) })
  const recordsService = createRecordsService({ records: createRecordsRepository(db), logger })
  const rulesService = createRulesService({ rules: createRulesRepository(db), logger })
  const sessionsService = createSessionsService({ sessions: createSessionsRepository(db), logger })
  return {
    accessTokens,
    users,
    authService,
    driverAuthService,
    passwordAuthService,
    licencesService,
    sessionsService,
    rulesService,
    recordsService,
    parkPackService,
  }
}

export type Services = ReturnType<typeof createServices>

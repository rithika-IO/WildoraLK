import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/authenticate.ts'
import { createRateLimit, type RateLimitRule } from '../../middleware/rateLimit.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import { createDriverAuthController } from './driverAuth.controller.ts'
import type { DriverAuthService } from './driverAuth.service.ts'

export interface DriverAuthRateLimits {
  register: RateLimitRule
  requestCode: RateLimitRule
  verifyCode: RateLimitRule
}

/** Per IP address. Generous enough for a family sharing Wi-Fi, tight enough to stop scripts. */
export const DEFAULT_DRIVER_AUTH_LIMITS: DriverAuthRateLimits = {
  register: { windowMinutes: 60, limit: 10 },
  requestCode: { windowMinutes: 15, limit: 10 },
  verifyCode: { windowMinutes: 15, limit: 20 },
}

export interface DriverAuthRoutesDeps {
  driverAuthService: DriverAuthService
  accessTokens: AccessTokens
  /** `false` turns limits off; only the integration tests do that. */
  rateLimits?: DriverAuthRateLimits | false
}

/** Mounted at /api/v1. US01: driver sign-up, sign-in by SMS code, and licence resubmission. */
export function createDriverAuthRouter({
  driverAuthService,
  accessTokens,
  rateLimits = DEFAULT_DRIVER_AUTH_LIMITS,
}: DriverAuthRoutesDeps) {
  const controller = createDriverAuthController(driverAuthService)
  // An empty list adds no middleware, so `...guard('x')` simply disappears when limits are off.
  const guard = (endpoint: keyof DriverAuthRateLimits) =>
    rateLimits ? [createRateLimit(rateLimits[endpoint])] : []

  const router = Router()
  router.post('/auth/driver/register', ...guard('register'), controller.register)
  router.post('/auth/driver/request-code', ...guard('requestCode'), controller.requestCode)
  router.post('/auth/driver/verify-code', ...guard('verifyCode'), controller.verifyCode)
  router.put(
    '/drivers/me/licence',
    requireAuth(accessTokens),
    requireRole('driver'),
    controller.resubmitLicence,
  )
  return router
}

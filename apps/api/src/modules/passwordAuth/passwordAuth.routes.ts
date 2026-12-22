import { Router } from 'express'
import { createRateLimit, type RateLimitRule } from '../../middleware/rateLimit.ts'
import { createPasswordAuthController } from './passwordAuth.controller.ts'
import type { PasswordAuthService } from './passwordAuth.service.ts'

export interface PasswordAuthRateLimits {
  visitorRegister: RateLimitRule
  visitorLogin: RateLimitRule
  adminLogin: RateLimitRule
}

/** Per IP address. Admin sign-in is the tightest: it guards the most powerful accounts. */
export const DEFAULT_PASSWORD_AUTH_LIMITS: PasswordAuthRateLimits = {
  visitorRegister: { windowMinutes: 60, limit: 10 },
  visitorLogin: { windowMinutes: 15, limit: 10 },
  adminLogin: { windowMinutes: 15, limit: 5 },
}

export interface PasswordAuthRoutesDeps {
  passwordAuthService: PasswordAuthService
  secureCookies: boolean
  /** `false` turns limits off; only the integration tests do that. */
  rateLimits?: PasswordAuthRateLimits | false
}

/** Mounted at /api/v1. M1 task: visitor sign-up and sign-in, admin sign-in. */
export function createPasswordAuthRouter({
  passwordAuthService,
  secureCookies,
  rateLimits = DEFAULT_PASSWORD_AUTH_LIMITS,
}: PasswordAuthRoutesDeps) {
  const controller = createPasswordAuthController(passwordAuthService, secureCookies)
  const guard = (endpoint: keyof PasswordAuthRateLimits) =>
    rateLimits ? [createRateLimit(rateLimits[endpoint])] : []

  const router = Router()
  router.post('/auth/visitor/register', ...guard('visitorRegister'), controller.registerVisitor)
  router.post('/auth/visitor/login', ...guard('visitorLogin'), controller.loginVisitor)
  router.post('/auth/admin/login', ...guard('adminLogin'), controller.loginAdmin)
  return router
}

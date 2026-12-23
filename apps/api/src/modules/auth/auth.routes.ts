import { Router } from 'express'
import { requireAuth } from '../../middleware/authenticate.ts'
import type { AccessTokens } from './accessTokens.ts'
import { createAuthController } from './auth.controller.ts'
import type { AuthService } from './auth.service.ts'

export interface AuthRoutesDeps {
  authService: AuthService
  accessTokens: AccessTokens
  secureCookies: boolean
}

/** Mounted at /api/v1. Login endpoints for each user type are added by US01 and the M1 task. */
export function createAuthRouter({ authService, accessTokens, secureCookies }: AuthRoutesDeps) {
  const controller = createAuthController(authService, secureCookies)
  const router = Router()
  router.post('/auth/refresh', controller.refresh)
  router.post('/auth/logout', controller.logout)
  router.get('/me', requireAuth(accessTokens), controller.me)
  return router
}

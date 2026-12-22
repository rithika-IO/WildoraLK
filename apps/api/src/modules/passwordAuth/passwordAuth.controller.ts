import { passwordLoginRequestSchema, visitorRegisterRequestSchema } from '@wildoralk/shared'
import type { Request, Response } from 'express'
import { validate } from '../../lib/validate.ts'
import { REFRESH_TOKEN_TTL_DAYS, type IssuedSession } from '../auth/auth.service.ts'
import { deliverRefreshToken } from '../auth/refreshCookie.ts'
import type { PasswordAuthService } from './passwordAuth.service.ts'

const REFRESH_MAX_AGE_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000

/**
 * Visitors and admins use the web apps, so the refresh token always goes into the httpOnly
 * cookie and never into the JSON body (page scripts cannot steal what they cannot read).
 */
export function createPasswordAuthController(service: PasswordAuthService, secureCookies: boolean) {
  function sendSession(res: Response, issued: IssuedSession, status = 200) {
    deliverRefreshToken(res, issued.refreshToken, false, secureCookies, REFRESH_MAX_AGE_MS)
    res.status(status).json(issued.session)
  }

  return {
    /** POST /api/v1/auth/visitor/register -> 201 */
    async registerVisitor(req: Request, res: Response): Promise<void> {
      const body = validate(visitorRegisterRequestSchema, req.body)
      sendSession(res, await service.registerVisitor(body), 201)
    },

    /** POST /api/v1/auth/visitor/login */
    async loginVisitor(req: Request, res: Response): Promise<void> {
      const { email, password } = validate(passwordLoginRequestSchema, req.body)
      sendSession(res, await service.loginVisitor(email, password))
    },

    /** POST /api/v1/auth/admin/login */
    async loginAdmin(req: Request, res: Response): Promise<void> {
      const { email, password } = validate(passwordLoginRequestSchema, req.body)
      sendSession(res, await service.loginAdmin(email, password))
    },
  }
}

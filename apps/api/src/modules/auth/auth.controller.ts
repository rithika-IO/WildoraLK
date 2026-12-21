import { refreshRequestSchema } from '@wildoralk/shared'
import type { Request, Response } from 'express'
import { validate } from '../../lib/validate.ts'
import { currentUser } from '../../middleware/authenticate.ts'
import { REFRESH_TOKEN_TTL_DAYS, type AuthService } from './auth.service.ts'
import {
  deliverRefreshToken,
  readRefreshToken,
  REFRESH_COOKIE,
  refreshCookieOptions,
} from './refreshCookie.ts'
import { unauthenticated } from '../../lib/errors.ts'

const REFRESH_MAX_AGE_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000

export function createAuthController(service: AuthService, secureCookies: boolean) {
  return {
    /** POST /api/v1/auth/refresh */
    async refresh(req: Request, res: Response): Promise<void> {
      const body = validate(refreshRequestSchema, req.body ?? {})
      const presented = readRefreshToken(req, body.refreshToken)
      if (!presented) throw unauthenticated()

      const issued = await service.refresh(presented)
      const refreshToken = deliverRefreshToken(
        res,
        issued.refreshToken,
        Boolean(body.refreshToken),
        secureCookies,
        REFRESH_MAX_AGE_MS,
      )
      res.json({ ...issued.session, ...(refreshToken && { refreshToken }) })
    },

    /** POST /api/v1/auth/logout: always 204, even if the token was unknown. */
    async logout(req: Request, res: Response): Promise<void> {
      const body = validate(refreshRequestSchema, req.body ?? {})
      await service.logout(readRefreshToken(req, body.refreshToken))
      res.clearCookie(REFRESH_COOKIE, refreshCookieOptions(secureCookies))
      res.status(204).end()
    },

    /** GET /api/v1/me */
    async me(req: Request, res: Response): Promise<void> {
      res.json(await service.me(currentUser(req).userId))
    },
  }
}

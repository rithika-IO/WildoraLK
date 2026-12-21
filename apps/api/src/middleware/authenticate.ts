import type { LicenceStatus, UserRole } from '@wildoralk/shared'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { AppError, forbidden, unauthenticated } from '../lib/errors.ts'
import type { AccessTokenClaims, AccessTokens } from '../modules/auth/accessTokens.ts'

// Lets TypeScript know that requireAuth adds `req.auth`.
declare module 'express-serve-static-core' {
  interface Request {
    auth?: AccessTokenClaims
  }
}

/** For handlers behind requireAuth: returns the signed-in user, or fails loudly if misused. */
export function currentUser(req: Request): AccessTokenClaims {
  if (!req.auth) throw unauthenticated()
  return req.auth
}

/** Checks the `Authorization: Bearer <token>` header and attaches the user to the request. */
export function requireAuth(accessTokens: AccessTokens): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.get('authorization') ?? ''
    const [scheme, token] = header.split(' ')
    if (scheme !== 'Bearer' || !token) throw unauthenticated()

    const claims = await accessTokens.verify(token)
    if (!claims) throw unauthenticated()
    req.auth = claims
    next()
  }
}

/** Use after requireAuth. Example: requireRole('admin') guards every /admin route (US02 #5). */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(req).role)) throw forbidden()
    next()
  }
}

/**
 * Use after requireAuth on driver-only features. Pending, rejected or suspended drivers get
 * 403 LICENCE_NOT_APPROVED, which the driver app turns into a clear message (US01 #2).
 * The status is read from the database on every request, so an approval or suspension takes
 * effect immediately, not only after the access token expires.
 */
export function requireApprovedDriver(
  findLicenceStatus: (userId: string) => Promise<LicenceStatus | null>,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const user = currentUser(req)
    if (user.role !== 'driver') throw forbidden()
    const status = await findLicenceStatus(user.userId)
    if (status !== 'approved') {
      throw new AppError(
        403,
        'LICENCE_NOT_APPROVED',
        status === 'pending'
          ? 'Your licence is waiting for approval.'
          : 'Your licence is not approved. Check your account for details.',
      )
    }
    next()
  }
}

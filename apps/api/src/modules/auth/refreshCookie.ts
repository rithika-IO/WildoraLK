import type { CookieOptions, Request, Response } from 'express'

/**
 * Web apps keep the refresh token in an httpOnly cookie: page JavaScript cannot read it, so a
 * cross-site scripting bug cannot steal it. Path limits it to the auth endpoints, and
 * SameSite=Lax stops other websites from sending it with their requests.
 */
export const REFRESH_COOKIE = 'wildora_refresh'

export function refreshCookieOptions(secure: boolean, maxAgeMs?: number): CookieOptions {
  return {
    httpOnly: true,
    secure, // HTTPS only in production
    sameSite: 'lax',
    path: '/api/v1/auth',
    ...(maxAgeMs !== undefined && { maxAge: maxAgeMs }),
  }
}

/** Mobile sends the token in the JSON body; browsers send the cookie automatically. */
export function readRefreshToken(req: Request, bodyToken: string | undefined): string | undefined {
  if (bodyToken) return bodyToken
  const cookies = req.cookies as Record<string, string> | undefined
  return cookies?.[REFRESH_COOKIE]
}

/** Answers like the request came in: body token for mobile, cookie for web. */
export function deliverRefreshToken(
  res: Response,
  token: string,
  viaBody: boolean,
  secure: boolean,
  maxAgeMs: number,
): string | undefined {
  if (viaBody) return token
  res.cookie(REFRESH_COOKIE, token, refreshCookieOptions(secure, maxAgeMs))
  return undefined
}

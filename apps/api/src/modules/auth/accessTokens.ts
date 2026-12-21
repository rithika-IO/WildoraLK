import type { UserRole } from '@wildoralk/shared'
import { jwtVerify, SignJWT } from 'jose'

/**
 * Short-lived access tokens (JWT, HS256, 15 minutes). The API trusts the role inside a token
 * only because it signed the token itself with JWT_SECRET; a changed token fails verification.
 * Short lifetime limits the damage if one leaks; the refresh token gets a new one.
 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
const ISSUER = 'wildoralk-api'
const AUDIENCE = 'wildoralk-apps'

export interface AccessTokenClaims {
  userId: string
  role: UserRole
}

export function createAccessTokens(secret: string) {
  const key = new TextEncoder().encode(secret)

  return {
    async sign(claims: AccessTokenClaims, now = new Date()) {
      const issuedAt = Math.floor(now.getTime() / 1000)
      const expiresAt = new Date((issuedAt + ACCESS_TOKEN_TTL_SECONDS) * 1000)
      const token = await new SignJWT({ role: claims.role })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(claims.userId)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt(issuedAt)
        .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
        .sign(key)
      return { token, expiresAt }
    },

    /** Returns the claims, or null for any invalid, expired or tampered token. */
    async verify(token: string): Promise<AccessTokenClaims | null> {
      try {
        // Pinning the algorithm stops "alg: none" and algorithm-confusion attacks.
        const { payload } = await jwtVerify(token, key, {
          issuer: ISSUER,
          audience: AUDIENCE,
          algorithms: ['HS256'],
        })
        if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') return null
        return { userId: payload.sub, role: payload.role as UserRole }
      } catch {
        return null
      }
    },
  }
}

export type AccessTokens = ReturnType<typeof createAccessTokens>

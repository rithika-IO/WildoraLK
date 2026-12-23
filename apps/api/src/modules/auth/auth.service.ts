import type { AuthSession, AuthUser, MeResponse } from '@wildoralk/shared'
import type { Logger } from 'pino'
import { notFound, unauthenticated } from '../../lib/errors.ts'
import { generateOpaqueToken, sha256 } from '../../lib/secureRandom.ts'
import type { UsersRepository } from '../users/users.repository.ts'
import type { AccessTokens } from './accessTokens.ts'
import type { RefreshTokensRepository } from './refreshTokens.repository.ts'

export const REFRESH_TOKEN_TTL_DAYS = 30

export interface AuthServiceDeps {
  accessTokens: AccessTokens
  refreshTokens: RefreshTokensRepository
  users: UsersRepository
  logger: Logger
  now?: () => Date
}

/** A session plus the raw refresh token, which only the controller decides how to deliver. */
export interface IssuedSession {
  session: Omit<AuthSession, 'refreshToken'>
  refreshToken: string
}

export function createAuthService({
  accessTokens,
  refreshTokens,
  users,
  logger,
  now = () => new Date(),
}: AuthServiceDeps) {
  function refreshExpiry() {
    return new Date(now().getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  }

  async function buildSession(user: AuthUser, refreshToken: string): Promise<IssuedSession> {
    const access = await accessTokens.sign({ userId: user.userId, role: user.role }, now())
    return {
      refreshToken,
      session: {
        accessToken: access.token,
        accessTokenExpiresAt: access.expiresAt.toISOString(),
        user,
      },
    }
  }

  return {
    /** Starts a new session after a successful sign-in (used by the login stories). */
    async issueSession(user: AuthUser): Promise<IssuedSession> {
      const refreshToken = generateOpaqueToken()
      await refreshTokens.insert({
        userId: user.userId,
        tokenHash: sha256(refreshToken),
        expiresAt: refreshExpiry(),
      })
      return buildSession(user, refreshToken)
    },

    /** Swaps a valid refresh token for a new access token AND a new refresh token. */
    async refresh(presentedToken: string): Promise<IssuedSession> {
      const stored = await refreshTokens.findByHash(sha256(presentedToken))
      if (!stored) throw unauthenticated()

      if (stored.revokedAt) {
        // A revoked token came back: someone copied it. End every session of this user.
        logger.warn({ userId: stored.userId }, 'Refresh token reuse detected; revoking all')
        await refreshTokens.revokeAllForUser(stored.userId)
        throw unauthenticated()
      }
      if (stored.expiresAt <= now()) throw unauthenticated()

      const user = await users.findById(stored.userId)
      if (!user) throw unauthenticated()

      const newToken = generateOpaqueToken()
      const rotated = await refreshTokens.rotate(stored.tokenId, {
        userId: user.userId,
        tokenHash: sha256(newToken),
        expiresAt: refreshExpiry(),
      })
      if (!rotated) throw unauthenticated() // lost a race with another refresh
      return buildSession(user, newToken)
    },

    /** Logging out revokes the refresh token; the short access token simply expires. */
    async logout(presentedToken: string | undefined): Promise<void> {
      if (!presentedToken) return
      const stored = await refreshTokens.findByHash(sha256(presentedToken))
      if (stored) await refreshTokens.revoke(stored.tokenId)
    },

    async me(userId: string): Promise<MeResponse> {
      const user = await users.findById(userId)
      if (!user) throw notFound('User not found.')
      const driver = user.role === 'driver' ? await users.findDriverProfile(userId) : null
      return { user, driver }
    },
  }
}

export type AuthService = ReturnType<typeof createAuthService>

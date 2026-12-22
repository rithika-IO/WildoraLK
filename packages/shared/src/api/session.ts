import type { AuthSession } from '../schemas/auth.ts'
import { ApiError, createApiClient, type ApiClientOptions } from './client.ts'

/**
 * Where the refresh token is kept. The driver app passes one backed by the phone's secure
 * storage. Web apps pass none: the browser keeps the token in an httpOnly cookie that the
 * page's JavaScript can never read.
 */
export interface RefreshTokenStore {
  load(): Promise<string | null>
  save(token: string): Promise<void>
  clear(): Promise<void>
}

export interface AuthSessionOptions extends Omit<ApiClientOptions, 'getAccessToken'> {
  store?: RefreshTokenStore
}

/**
 * Everything an app needs to stay signed in, shared by the driver, visitor and admin apps:
 * the API client, the in-memory access token, and a refresh that runs at most once at a time.
 */
export function createAuthSession(baseUrl: string, options: AuthSessionOptions = {}) {
  const { store, ...clientOptions } = options
  // The access token lives only in memory: gone when the tab or app closes, never in storage.
  let accessToken: string | null = null
  const api = createApiClient(baseUrl, { ...clientOptions, getAccessToken: () => accessToken })
  let refreshInFlight: Promise<boolean> | null = null

  async function save(session: AuthSession): Promise<void> {
    accessToken = session.accessToken
    if (store && session.refreshToken) await store.save(session.refreshToken)
  }

  async function clear(): Promise<void> {
    accessToken = null
    await store?.clear()
  }

  /**
   * Swaps the refresh token for a new pair. Returns false when there is no valid session.
   *
   * "Single flight": if three screens notice an expired access token at the same moment, they
   * all wait for ONE refresh. Two refreshes would send the same token twice, and the API's
   * reuse detection would then sign the user out everywhere.
   */
  function refresh(): Promise<boolean> {
    refreshInFlight ??= (async () => {
      try {
        const token = store ? await store.load() : null
        if (store && !token) return false
        await save(await api.refresh(token ?? undefined))
        return true
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await clear() // expired or revoked: sign in again
          return false
        }
        throw error // no connection: keep the token and try again later
      } finally {
        refreshInFlight = null
      }
    })()
    return refreshInFlight
  }

  /** Runs a call that needs a signed-in user, refreshing the access token once if needed. */
  async function withAuth<T>(call: () => Promise<T>): Promise<T> {
    if (!accessToken && !(await refresh())) {
      throw new ApiError(401, 'Please sign in.', 'UNAUTHENTICATED') // nothing to send
    }
    try {
      return await call()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && (await refresh())) return call()
      throw error
    }
  }

  /** Revokes the session on the server if it can, and always forgets it locally. */
  async function logout(): Promise<void> {
    const token = store ? await store.load() : null
    await api.logout(token ?? undefined).catch(() => undefined)
    await clear()
  }

  return {
    api,
    save,
    clear,
    refresh,
    withAuth,
    logout,
    /** For the very first screen: is there anything stored that might still be valid? */
    async mightBeSignedIn(): Promise<boolean> {
      return store ? (await store.load()) !== null : true // web: only the cookie knows
    },
  }
}

export type AuthSessionManager = ReturnType<typeof createAuthSession>

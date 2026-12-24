import { ApiError, createApiClient, type AuthSession } from '@wildoralk/shared'
import * as SecureStore from 'expo-secure-store'

/**
 * Set EXPO_PUBLIC_API_URL in apps/driver/.env. Expo replaces process.env.EXPO_PUBLIC_* with the
 * real value when it bundles the app, so it must be written out in full like this.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'

// ---- Where the tokens live ----
// Access token: in memory only. It lasts 15 minutes and disappears when the app closes.
// Refresh token: in the phone's secure storage (iOS Keychain / Android Keystore), which other
// apps cannot read. Never in AsyncStorage, which is plain unencrypted files.
const REFRESH_TOKEN_KEY = 'wildoralk.refreshToken'
let accessToken: string | null = null

export const api = createApiClient(API_URL, { getAccessToken: () => accessToken })

export async function saveSession(session: AuthSession): Promise<void> {
  accessToken = session.accessToken
  if (session.refreshToken) {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, session.refreshToken)
  }
}

export async function clearSession(): Promise<void> {
  accessToken = null
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
}

export function getStoredRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY)
}

let refreshInFlight: Promise<boolean> | null = null

/**
 * Swaps the stored refresh token for a new pair. Returns false when there is no valid session.
 *
 * "Single flight": if three screens notice an expired access token at the same moment, they
 * all wait for ONE refresh. Without this, the second refresh would send a token the first one
 * already used, and the API's reuse detection would sign the driver out everywhere.
 */
export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const token = await getStoredRefreshToken()
      if (!token) return false
      await saveSession(await api.refresh(token))
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSession() // expired or revoked: sign in again
        return false
      }
      throw error // no signal: keep the token and try again later
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}

/** Runs a call that needs the driver to be signed in, refreshing the access token if needed. */
export async function withAuth<T>(call: () => Promise<T>): Promise<T> {
  if (!accessToken) await refreshSession()
  try {
    return await call()
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && (await refreshSession())) {
      return call()
    }
    throw error
  }
}

import { createAuthSession, type RefreshTokenStore } from '@wildoralk/shared'
import * as SecureStore from 'expo-secure-store'

/**
 * Set EXPO_PUBLIC_API_URL in apps/driver/.env. Expo replaces process.env.EXPO_PUBLIC_* with the
 * real value when it bundles the app, so it must be written out in full like this.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'

// The refresh token lives in the phone's secure storage (iOS Keychain / Android Keystore),
// which other apps cannot read. Never in AsyncStorage, which is plain unencrypted files.
const REFRESH_TOKEN_KEY = 'wildoralk.refreshToken'
const secureStore: RefreshTokenStore = {
  load: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  save: (token) => SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
}

/** The same session logic as the web apps (packages/shared), with phone storage plugged in. */
export const session = createAuthSession(API_URL, { store: secureStore })
export const { api, withAuth } = session

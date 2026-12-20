import { createApiClient } from '@wildoralk/shared'

/**
 * Set EXPO_PUBLIC_API_URL in apps/driver/.env. Expo replaces process.env.EXPO_PUBLIC_* with the
 * real value when it bundles the app, so it must be written out in full like this.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'

export const api = createApiClient(API_URL)

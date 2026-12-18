import { createApiClient } from '@wildoralk/shared'

/** Set in .env (VITE_API_URL). Falls back to the local API for development. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export const api = createApiClient(API_URL)

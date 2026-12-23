import { createAuthSession } from '@wildoralk/shared'

/** Set in .env (VITE_API_URL). Falls back to the local API for development. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

/**
 * credentials: 'include' lets the browser send and store the httpOnly refresh cookie on calls
 * to the API. The access token stays in memory; nothing is put in localStorage, where any
 * script on the page (including an injected one) could read it.
 */
export const session = createAuthSession(API_URL, { credentials: 'include' })
export const { api, withAuth } = session

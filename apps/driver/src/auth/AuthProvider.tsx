import { ApiError, type AuthSession, type MeResponse } from '@wildoralk/shared'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, clearSession, getStoredRefreshToken, saveSession, withAuth } from '../lib/api.ts'

/**
 * - loading:   just opened; checking the stored session
 * - offline:   a session is stored but the API could not be reached to check it
 * - signedOut: no valid session; show sign-in
 * - signedIn:  we know who the driver is and their licence status
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'offline' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; me: MeResponse }

interface AuthContextValue {
  state: AuthState
  /** Call after verify-code succeeds. */
  signIn: (session: AuthSession) => Promise<void>
  signOut: () => Promise<void>
  /** Asks the API again, e.g. "has my licence been approved yet?". */
  reload: () => Promise<void>
  /** Uses an up-to-date /me that another call already returned (e.g. after a resubmission). */
  setMe: (me: MeResponse) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Holds "who is signed in" for the whole app. Screens read it with useAuth(). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const queryClient = useQueryClient()

  const reload = useCallback(async () => {
    try {
      const me = await withAuth(() => api.me())
      setState({ status: 'signedIn', me })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSession()
        setState({ status: 'signedOut' })
        return
      }
      // No signal: keep whatever we showed before; on first load, say we are offline.
      setState((previous) => (previous.status === 'loading' ? { status: 'offline' } : previous))
    }
  }, [])

  // On app start: is a session stored on this phone? If so, check it with the API.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const stored = await getStoredRefreshToken()
      if (cancelled) return
      if (stored) await reload()
      else setState({ status: 'signedOut' })
    })()
    return () => {
      cancelled = true
    }
  }, [reload])

  const signIn = useCallback(
    async (session: AuthSession) => {
      await saveSession(session)
      await reload()
    },
    [reload],
  )

  const signOut = useCallback(async () => {
    const refreshToken = await getStoredRefreshToken()
    // Tell the API to revoke the token, but sign out on this phone even without signal.
    await api.logout(refreshToken ?? undefined).catch(() => undefined)
    await clearSession()
    queryClient.clear() // forget cached data that belonged to this driver
    setState({ status: 'signedOut' })
  }, [queryClient])

  const setMe = useCallback((me: MeResponse) => setState({ status: 'signedIn', me }), [])

  const value = useMemo(
    () => ({ state, signIn, signOut, reload, setMe }),
    [state, signIn, signOut, reload, setMe],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}

/** For screens that only show when signed in (the layout's guard makes sure of that). */
export function useSignedInMe(): MeResponse | null {
  const { state } = useAuth()
  return state.status === 'signedIn' ? state.me : null
}

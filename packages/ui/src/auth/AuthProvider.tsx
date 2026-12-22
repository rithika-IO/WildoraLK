import {
  ApiError,
  type AuthSession,
  type AuthSessionManager,
  type MeResponse,
  type UserRole,
} from '@wildoralk/shared'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

/**
 * - loading:   just opened; checking whether a session exists
 * - offline:   could not reach the API to check
 * - signedOut: no valid session
 * - wrongRole: signed in, but as someone this app is not for (e.g. an admin in the visitor app;
 *              both web apps share one API cookie in the same browser)
 * - signedIn:  we know who the user is
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'offline' }
  | { status: 'signedOut' }
  | { status: 'wrongRole'; me: MeResponse }
  | { status: 'signedIn'; me: MeResponse }

export interface AuthContextValue {
  state: AuthState
  /** Call after a successful login or sign-up. */
  signIn: (session: AuthSession) => Promise<void>
  signOut: () => Promise<void>
  /** Asks the API again (e.g. "has my licence been approved yet?"). */
  reload: () => Promise<void>
  /** Uses an up-to-date /me that another call already returned. */
  setMe: (me: MeResponse) => void
}

interface AuthProviderProps {
  session: AuthSessionManager
  /** Roles this app is for: ['driver'], ['visitor'] or ['admin']. */
  allowedRoles: readonly UserRole[]
  /** E.g. clear the TanStack Query cache, so the next user never sees old data. */
  onSignedOut?: () => void
  children: ReactNode
}

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Holds "who is signed in" for a whole app. Plain React (no DOM, no React Native), so the
 * driver, visitor and admin apps all use this one file. Screens read it with useAuth().
 */
export function AuthProvider({ session, allowedRoles, onSignedOut, children }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  const show = useCallback(
    (me: MeResponse) =>
      setState(
        allowedRoles.includes(me.user.role)
          ? { status: 'signedIn', me }
          : { status: 'wrongRole', me },
      ),
    [allowedRoles],
  )

  const reload = useCallback(async () => {
    try {
      show(await session.withAuth(() => session.api.me()))
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await session.clear()
        setState({ status: 'signedOut' })
        return
      }
      // No connection: keep what we showed before; on first load, say we are offline.
      setState((previous) => (previous.status === 'loading' ? { status: 'offline' } : previous))
    }
  }, [session, show])

  // On start: if a session might exist (a stored token, or a cookie on the web), check it.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (await session.mightBeSignedIn()) {
        if (!cancelled) await reload()
      } else if (!cancelled) {
        setState({ status: 'signedOut' })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [session, reload])

  const signIn = useCallback(
    async (issued: AuthSession) => {
      await session.save(issued)
      await reload()
    },
    [session, reload],
  )

  const signOut = useCallback(async () => {
    await session.logout()
    onSignedOut?.()
    setState({ status: 'signedOut' })
  }, [session, onSignedOut])

  const value = useMemo(
    () => ({ state, signIn, signOut, reload, setMe: show }),
    [state, signIn, signOut, reload, show],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}

/** For screens that only show when signed in (a route guard makes sure of that). */
export function useSignedInMe(): MeResponse | null {
  const { state } = useAuth()
  return state.status === 'signedIn' ? state.me : null
}

import { ApiError } from '@wildoralk/shared'
import { useAuth } from '@wildoralk/ui/auth'
import { withAuth } from '../lib/api.ts'

/**
 * Runs a call for approved drivers. If the licence was suspended since the app was opened, any
 * of these calls finds out first: reload /me, and the layout moves to D-03 with the reason.
 */
export function useApprovedCall() {
  const { reload } = useAuth()
  return async <T>(call: () => Promise<T>): Promise<T> => {
    try {
      return await withAuth(call)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LICENCE_NOT_APPROVED') void reload()
      throw error
    }
  }
}

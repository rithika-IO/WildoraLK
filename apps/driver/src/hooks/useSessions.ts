import { ApiError } from '@wildoralk/shared'
import { useAuth } from '@wildoralk/ui/auth'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, withAuth } from '../lib/api.ts'

// Every key starts with 'sessions', so one invalidate refreshes places left and my bookings.
const ALL = ['sessions'] as const

/**
 * Runs a call for approved drivers. If the licence was suspended since the app was opened, any
 * of these calls finds out first: reload /me, and the layout moves to D-03 with the reason.
 */
function useApprovedCall() {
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

/** Places left on one day. Refreshed every 30 s, because other drivers are booking too. */
export function useSessions(date: string) {
  const run = useApprovedCall()
  return useQuery({
    queryKey: [...ALL, 'day', date],
    queryFn: () => run(() => api.getSessions(date)),
    refetchInterval: 30_000,
  })
}

export function useMyBookings() {
  const run = useApprovedCall()
  return useQuery({
    queryKey: [...ALL, 'mine'],
    queryFn: () => run(() => api.getMyBookings()),
  })
}

/** Booking and cancelling share the same follow-up, so both go through here. */
function useBookingAction<T>(action: (id: string) => Promise<T>) {
  const queryClient = useQueryClient()
  const run = useApprovedCall()
  return useMutation({
    mutationFn: (id: string) => run(() => action(id)),
    // Also after an error: "session full" means the places on screen are out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALL }),
  })
}

export const useBookSession = () => useBookingAction(api.bookSession)
export const useCancelBooking = () => useBookingAction(api.cancelBooking)

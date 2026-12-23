import type { LicenceDecision, LicenceQueueQuery, RegisterJeepRequest } from '@wildoralk/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, withAuth } from '../lib/api.ts'

// Every key starts with 'licences', so one invalidate refreshes the queue, counts and details.
const ALL = ['licences'] as const

export function useLicenceQueue(query: LicenceQueueQuery) {
  return useQuery({
    queryKey: [...ALL, 'queue', query],
    queryFn: () => withAuth(() => api.getLicenceQueue(query)),
    placeholderData: keepPreviousData, // keep the old rows while the next page loads
  })
}

export function useLicenceDetail(driverId: string) {
  return useQuery({
    queryKey: [...ALL, 'detail', driverId],
    queryFn: () => withAuth(() => api.getLicenceDetail(driverId)),
    // Never swap the details under an admin who is part-way through the checklist. If the
    // driver edits them meanwhile, the API refuses the decision and asks for a reload.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
  })
}

export function useOperators() {
  return useQuery({
    queryKey: ['operators'],
    queryFn: () => withAuth(() => api.getOperators()),
  })
}

export function useDecideLicence(driverId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (decision: LicenceDecision) =>
      withAuth(() => api.decideLicence(driverId, decision)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL }),
  })
}

export function useRegisterJeep() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (jeep: RegisterJeepRequest) => withAuth(() => api.registerJeep(jeep)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ALL }),
  })
}

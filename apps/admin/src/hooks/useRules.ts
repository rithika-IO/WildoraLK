import type { UpdateRulesRequest } from '@wildoralk/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, withAuth } from '../lib/api.ts'

const KEY = ['rules'] as const

export function useRules() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => withAuth(() => api.getRules()),
    // Never swap the values under an admin who is editing. If another admin saves meanwhile,
    // the API refuses this save and the page asks for a reload.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
  })
}

export function useSaveRules() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateRulesRequest) => withAuth(() => api.updateRules(body)),
    // The answer is the saved rules, so the page needs no second request.
    onSuccess: (saved) => queryClient.setQueryData(KEY, saved),
  })
}

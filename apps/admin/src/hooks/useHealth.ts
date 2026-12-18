import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api.ts'

/** Live API status, refreshed every 15 seconds. TanStack Query handles caching and retries. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
    refetchInterval: 15_000,
  })
}

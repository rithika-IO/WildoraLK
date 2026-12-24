import { isPackOutdated } from '@wildoralk/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api.ts'
import { loadPack, savePack } from '../lib/packStore.ts'
import { phoneDatabase } from '../lib/phoneDatabase.ts'
import { useApprovedCall } from './useApprovedCall.ts'

const SAVED = ['parkPack', 'saved'] as const

/** The pack on this phone. Reads only SQLite, so it works with no signal. null = none yet. */
export function useSavedPack() {
  return useQuery({
    queryKey: SAVED,
    queryFn: async () => loadPack(await phoneDatabase()),
    networkMode: 'always', // not a network call, so never wait for a connection
    staleTime: Infinity, // only a download changes it, and that updates it below
  })
}

/**
 * - checking: asking the server
 * - unknown:  could not ask (no signal); the saved pack is still used
 */
export type PackFreshness = 'checking' | 'unknown' | 'current' | 'outdated'

/** Compares the saved pack with the server's version each time the app is opened (criterion 3). */
export function usePackFreshness(enabled: boolean): PackFreshness {
  const run = useApprovedCall()
  const saved = useSavedPack()
  const latest = useQuery({
    queryKey: ['parkPack', 'version'],
    queryFn: () => run(() => api.getParkPackVersion()),
    enabled: enabled && Boolean(saved.data),
  })
  if (!enabled) return 'unknown'
  if (!saved.data || !latest.data) return latest.isError ? 'unknown' : 'checking'
  if (isPackOutdated(saved.data.pack, latest.data)) return 'outdated'
  return latest.isError ? 'unknown' : 'current' // the last check failed: do not claim more
}

export function useDownloadPack() {
  const queryClient = useQueryClient()
  const run = useApprovedCall()
  return useMutation({
    mutationFn: async () => {
      // The client checks the whole pack before it is returned. Nothing is written until then,
      // so a broken download can never damage the saved pack.
      const pack = await run(() => api.getParkPack())
      return savePack(await phoneDatabase(), pack, new Date())
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData(SAVED, saved)
      await queryClient.invalidateQueries({ queryKey: ['parkPack', 'version'] })
    },
  })
}

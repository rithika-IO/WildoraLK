import type { RecordsPage, RecordsQuery } from '@wildoralk/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, withAuth } from '../lib/api.ts'

interface RecordsApi<Item, Edit> {
  list: (query: Partial<RecordsQuery>) => Promise<RecordsPage<Item>>
  get: (id: string) => Promise<Item>
  update: (id: string, body: Edit) => Promise<Item>
}

/**
 * A saved jeep changes what the driver and operator pages show (and the licence pages), so
 * after any save everything is loaded again instead of guessing what else is affected.
 */
function useRefreshAll() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries()
}

/** The same three hooks for drivers, jeeps and operators. */
function recordHooks<Item, Edit>(key: string, records: RecordsApi<Item, Edit>) {
  return {
    useList: (query: RecordsQuery) =>
      useQuery({
        queryKey: ['records', key, 'list', query],
        queryFn: () => withAuth(() => records.list(query)),
        placeholderData: keepPreviousData,
      }),

    useOne: (id: string) =>
      useQuery({
        queryKey: ['records', key, 'one', id],
        queryFn: () => withAuth(() => records.get(id)),
        // Never swap the values under an admin who is editing (see useLicenceDetail).
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: 0,
      }),

    useSave: (id: string) => {
      const refreshAll = useRefreshAll()
      return useMutation({
        mutationFn: (body: Edit) => withAuth(() => records.update(id, body)),
        onSuccess: refreshAll,
      })
    },
  }
}

export type RecordHooks<Item, Edit> = ReturnType<typeof recordHooks<Item, Edit>>

export const driverHooks = recordHooks('drivers', api.driverRecords)
export const jeepHooks = recordHooks('jeeps', api.vehicleRecords)
export const operatorHooks = recordHooks('operators', api.operatorRecords)

export function useCreateOperator() {
  const refreshAll = useRefreshAll()
  return useMutation({
    mutationFn: (body: Parameters<typeof api.createOperator>[0]) =>
      withAuth(() => api.createOperator(body)),
    onSuccess: refreshAll,
  })
}

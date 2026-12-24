import { PARK_ID, PARK_PACK_FORMAT, type ParkPack, type ParkPackVersion } from '@wildoralk/shared'
import { conflict } from '../../lib/errors.ts'
import type { ParkPackRepository } from './parkPack.repository.ts'

export interface ParkPackServiceDeps {
  packs: ParkPackRepository
  now?: () => Date
}

export function createParkPackService({ packs, now = () => new Date() }: ParkPackServiceDeps) {
  return {
    async version(): Promise<ParkPackVersion> {
      return { park: PARK_ID, format: PARK_PACK_FORMAT, version: await packs.findVersion() }
    },

    /** US08 criterion 1: for drivers with a booked session. */
    async download(userId: string): Promise<ParkPack> {
      if (!(await packs.hasCurrentBooking(userId, now()))) {
        throw conflict('Book a session first. Then you can download the park pack.')
      }
      return packs.build()
    },
  }
}

export type ParkPackService = ReturnType<typeof createParkPackService>

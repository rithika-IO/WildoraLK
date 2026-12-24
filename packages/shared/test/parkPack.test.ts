import { describe, expect, it } from 'vitest'
import { isPackOutdated, parkPackSchema, speedLimitOf, type ParkPack } from '../src/index.ts'

const ZONE = '00000000-0000-4000-8000-000000000402'
const ROAD = '00000000-0000-4000-8000-000000000601'
const pack: ParkPack = {
  park: 'yala-block-1',
  format: 1,
  version: 3,
  settings: { sightingExpiryMinutes: 45, outOfTurnMetres: 200 },
  roads: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [81.51, 6.36],
            [81.52, 6.37],
          ],
        },
        properties: { segmentId: ROAD, name: 'Coastal track', zoneId: ZONE },
      },
    ],
  },
  zones: [{ zoneId: ZONE, name: 'Block 1 coast', speedLimit: 25 }],
  species: [{ species: 'Leopard', defaultCap: 5, viewMinutes: 10, sensitive: true }],
  signal: { type: 'FeatureCollection', features: [] },
}

describe('park pack (US08)', () => {
  it('rejects a pack for another park, or in a format this app cannot read', () => {
    expect(parkPackSchema.safeParse(pack).success).toBe(true)
    expect(parkPackSchema.safeParse({ ...pack, park: 'wilpattu' }).success).toBe(false)
    expect(parkPackSchema.safeParse({ ...pack, format: 2 }).success).toBe(false)
  })

  it('is outdated when the version differs, also when it went down', () => {
    expect(isPackOutdated(pack, pack)).toBe(false)
    expect(isPackOutdated(pack, { ...pack, version: 4 })).toBe(true)
    expect(isPackOutdated(pack, { ...pack, version: 1 })).toBe(true)
  })

  it('finds the speed limit of a road through its zone', () => {
    expect(speedLimitOf(pack, ROAD)).toBe(25)
    expect(speedLimitOf(pack, ZONE)).toBeNull()
  })
})

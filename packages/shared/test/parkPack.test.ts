import { describe, expect, it } from 'vitest'
import { isPackOutdated, parkPackSchema, speedLimitOf } from '../src/index.ts'
import { SAMPLE_ROAD, samplePack as pack } from './samples.ts'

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
    expect(speedLimitOf(pack, SAMPLE_ROAD)).toBe(25)
    expect(speedLimitOf(pack, 'unknown-road')).toBeNull()
  })
})

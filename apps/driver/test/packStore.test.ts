import { DatabaseSync } from 'node:sqlite'
import { speedLimitOf, type ParkPack } from '@wildoralk/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { migrate, type Sql } from '../src/lib/database.ts'
import { loadPack, savePack } from '../src/lib/packStore.ts'
import { savedAtLabel, sizeLabel } from '../src/lib/packText.ts'

const ZONE = '00000000-0000-4000-8000-000000000402'
const ROAD = '00000000-0000-4000-8000-000000000601'
const NOW = new Date('2026-12-25T00:40:00Z')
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
  species: [{ species: 'කොටියා', defaultCap: 5, viewMinutes: 10, sensitive: true }],
  signal: { type: 'FeatureCollection', features: [] },
}

/** Node's SQLite with the method names of expo-sqlite. No network anywhere in this file. */
function testDatabase() {
  const sqlite = new DatabaseSync(':memory:')
  const db = {
    execAsync: async (source: string) => sqlite.exec(source),
    getFirstAsync: async (source: string, params: string[] = []) =>
      sqlite.prepare(source).get(...params) ?? null,
    runAsync: async (source: string, params: (string | number)[]) =>
      sqlite.prepare(source).run(...params),
  } as unknown as Sql
  return { db, sqlite }
}

let db: Sql
let sqlite: DatabaseSync
beforeEach(async () => {
  ;({ db, sqlite } = testDatabase())
  await migrate(db)
})

describe('park pack on the phone (US08)', () => {
  it('criterion 2: roads, limits and rules can be read back without the server', async () => {
    expect(await loadPack(db)).toBeNull()
    await savePack(db, pack, NOW)
    const saved = await loadPack(db)
    expect(saved?.pack).toEqual(pack)
    expect(speedLimitOf(saved!.pack, ROAD)).toBe(25)
  })

  it('criterion 4: remembers the size in bytes and the download time', async () => {
    const saved = await savePack(db, pack, NOW)
    expect(saved.sizeBytes).toBe(Buffer.byteLength(JSON.stringify(pack)))
    expect(await loadPack(db)).toMatchObject({
      sizeBytes: saved.sizeBytes,
      downloadedAt: NOW.toISOString(),
    })
  })

  it('an update replaces the old pack instead of adding a second one', async () => {
    await savePack(db, pack, NOW)
    await savePack(db, { ...pack, version: 4 }, NOW)
    expect((await loadPack(db))?.pack.version).toBe(4)
    expect(sqlite.prepare('SELECT count(*) AS n FROM park_packs').get()).toEqual({ n: 1 })
  })

  it('ignores a saved pack in a format this app cannot read', async () => {
    await savePack(db, { ...pack, format: 99 } as unknown as ParkPack, NOW)
    expect(await loadPack(db)).toBeNull()
  })

  it('migrating again (every app start) keeps the data', async () => {
    await savePack(db, pack, NOW)
    await migrate(db)
    expect(await loadPack(db)).not.toBeNull()
  })
})

it('labels: Sri Lankan time and readable sizes', () => {
  expect(savedAtLabel('2026-12-25T00:40:00Z')).toBe('Fri 25 Dec, 06:10')
  expect(savedAtLabel('2026-12-25T19:00:00Z')).toBe('Sat 26 Dec, 00:30')
  expect([sizeLabel(900), sizeLabel(1536), sizeLabel(20.4 * 1024 * 1024)]).toEqual([
    '900 bytes',
    '1.5 KB',
    '20.4 MB',
  ])
})

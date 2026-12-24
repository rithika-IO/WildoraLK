import { colomboDate, PARK_ID, PARK_PACK_FORMAT, type ParkPack } from '@wildoralk/shared'
import { and, asc, eq, gte, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import {
  driverProfiles,
  parkSettings,
  roadSegments,
  safariSessions,
  sessionBookings,
  speciesRules,
  speedZones,
} from '../../db/schema/index.ts'

type RoadGeometry = ParkPack['roads']['features'][number]['geometry']

/** Database access for the park pack (US08). */
export function createParkPackRepository(db: Database) {
  return {
    async findVersion(): Promise<number> {
      const [row] = await db.select({ version: parkSettings.version }).from(parkSettings)
      if (!row) throw new Error('park_settings is empty: run npm run db:migrate')
      return row.version
    },

    /** A booking for today (also when that session has started) or a later day. */
    async hasCurrentBooking(userId: string, now: Date): Promise<boolean> {
      const rows = await db
        .select({ bookingId: sessionBookings.bookingId })
        .from(sessionBookings)
        .innerJoin(driverProfiles, eq(driverProfiles.driverId, sessionBookings.driverId))
        .innerJoin(safariSessions, eq(safariSessions.sessionId, sessionBookings.sessionId))
        .where(
          and(
            eq(driverProfiles.userId, userId),
            eq(sessionBookings.status, 'booked'),
            gte(safariSessions.date, colomboDate(now)),
          ),
        )
        .limit(1)
      return rows.length > 0
    },

    /**
     * Builds the pack from four tables. REPEATABLE READ means all four queries see the
     * database at one moment. Without it, an admin saving in between could give a pack with
     * the old version number and some of the new rules, and the phone would never update.
     */
    async build(): Promise<ParkPack> {
      return db.transaction(
        async (tx) => {
          const [settings] = await tx.select().from(parkSettings)
          if (!settings) throw new Error('park_settings is empty: run npm run db:migrate')
          const roads = await tx
            .select({
              segmentId: roadSegments.segmentId,
              name: roadSegments.name,
              zoneId: roadSegments.zoneId,
              // 6 decimals is about 10 cm, far finer than phone GPS.
              geometry: sql<RoadGeometry>`ST_AsGeoJSON(${roadSegments.geom}, 6)::json`,
            })
            .from(roadSegments)
            .orderBy(asc(roadSegments.name), asc(roadSegments.segmentId))
          const zones = await tx.select().from(speedZones).orderBy(asc(speedZones.name))
          const species = await tx
            .select({
              species: speciesRules.species,
              defaultCap: speciesRules.defaultCap,
              viewMinutes: speciesRules.viewMinutes,
              sensitive: speciesRules.sensitive,
            })
            .from(speciesRules)
            .orderBy(asc(speciesRules.species))

          return {
            park: PARK_ID,
            format: PARK_PACK_FORMAT,
            version: settings.version,
            settings: {
              sightingExpiryMinutes: settings.sightingExpiryMinutes,
              outOfTurnMetres: settings.outOfTurnMetres,
            },
            roads: {
              type: 'FeatureCollection',
              features: roads.map(({ geometry, ...properties }) => ({
                type: 'Feature',
                geometry,
                properties,
              })),
            },
            zones,
            species,
            signal: { type: 'FeatureCollection', features: [] }, // US23 (M3) fills this in
          }
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      )
    },
  }
}

export type ParkPackRepository = ReturnType<typeof createParkPackRepository>

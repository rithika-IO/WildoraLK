import { z } from 'zod'
import { SPECIES_RULES, SPEED_LIMIT } from './rules.ts'

// US08: the park pack. Everything the driver app needs to know about the park when there is no
// signal, downloaded at the gate as one JSON file.
//
// M2 (turn times) and M3 (geofence, rule checks, signal map) read from this pack. To add
// something to it, add it here first: the API and the app both use this schema.

/** The only park for now. A pack for another park must never be used here. */
export const PARK_ID = 'yala-block-1'
export const PARK_NAME = 'Yala Block 1'

/**
 * Raise this when the shape below changes in a way that older apps cannot read. An app then
 * refuses the pack instead of misreading a rule.
 */
export const PARK_PACK_FORMAT = 1

/** [longitude, latitude], in that order, as GeoJSON requires. */
const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])

/** A GeoJSON FeatureCollection, the format map libraries read directly. */
const featureCollection = <G extends z.ZodType, P extends z.ZodType>(geometry: G, properties: P) =>
  z.object({
    type: z.literal('FeatureCollection'),
    features: z.array(z.object({ type: z.literal('Feature'), geometry, properties })),
  })

export const SIGNAL_LEVELS = ['good', 'weak', 'none'] as const

const packHeader = {
  park: z.literal(PARK_ID),
  format: z.literal(PARK_PACK_FORMAT),
  /** Goes up with every change an admin saves (US18). */
  version: z.number().int().min(1),
}

/** GET /api/v1/park-pack/version: small enough to check every time the app opens. */
export const parkPackVersionSchema = z.object(packHeader).meta({ id: 'ParkPackVersion' })
export type ParkPackVersion = z.infer<typeof parkPackVersionSchema>

/** GET /api/v1/park-pack */
export const parkPackSchema = z
  .object({
    ...packHeader,
    /** Rules with one value for the whole park. */
    settings: z.object({
      sightingExpiryMinutes: z.number().int(),
      outOfTurnMetres: z.number().int(),
    }),
    /** Roads carry the id of their zone; the speed limit is on the zone. */
    roads: featureCollection(
      z.object({ type: z.literal('LineString'), coordinates: z.array(position).min(2) }),
      z.object({ segmentId: z.uuid(), name: z.string(), zoneId: z.uuid() }),
    ),
    zones: z.array(
      z.object({
        zoneId: z.uuid(),
        name: z.string(),
        speedLimit: z.number().int().min(SPEED_LIMIT.min).max(SPEED_LIMIT.max), // km/h
      }),
    ),
    species: z.array(
      z.object({
        species: z.string(),
        defaultCap: z.number().int().min(SPECIES_RULES.defaultCap.min),
        viewMinutes: z.number().int().min(SPECIES_RULES.viewMinutes.min),
        sensitive: z.boolean(),
      }),
    ),
    /** Empty until the signal map exists (US23, M3). */
    signal: featureCollection(
      z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(position).min(4)) }),
      z.object({ level: z.enum(SIGNAL_LEVELS) }),
    ),
  })
  .meta({ id: 'ParkPack' })
export type ParkPack = z.infer<typeof parkPackSchema>

/**
 * "Different", not "older": if the server is ever restored from a backup its number can go
 * down, and phones must follow it then too.
 */
export const isPackOutdated = (saved: ParkPackVersion, latest: ParkPackVersion): boolean =>
  saved.version !== latest.version

/** The limit on one road, in km/h. null if the road is not in the pack. */
export function speedLimitOf(pack: ParkPack, segmentId: string): number | null {
  const road = pack.roads.features.find((f) => f.properties.segmentId === segmentId)
  const zone = pack.zones.find((z) => z.zoneId === road?.properties.zoneId)
  return zone?.speedLimit ?? null
}

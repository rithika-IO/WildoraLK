import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { lineString } from './postgis.ts'

// Park rules managed by admins in the admin console and sent to phones in the park pack.

// Changes apply to NEW sightings only (US18). A module that uses a cap or turn length must copy
// it into its own row when the sighting is created, and never look it up again later.

/** Rules with one value for the whole park. The CHECK on settings_id allows only one row. */
export const parkSettings = pgTable(
  'park_settings',
  {
    settingsId: smallint('settings_id').primaryKey().default(1),
    // Goes up with every saved change to ANY rule, so phones know their park pack is old (US08).
    version: integer('version').notNull().default(1),
    sightingExpiryMinutes: smallint('sighting_expiry_minutes').notNull().default(45),
    outOfTurnMetres: smallint('out_of_turn_metres').notNull().default(200),
    pointsPerRuleBreak: smallint('points_per_rule_break').notNull().default(10),
    appealWindowDays: smallint('appeal_window_days').notNull().default(7),
    sessionCapacity: smallint('session_capacity').notNull().default(30), // jeeps per session
  },
  (t) => [
    check('park_settings_one_row', sql`${t.settingsId} = 1`),
    check('park_settings_expiry_range', sql`${t.sightingExpiryMinutes} BETWEEN 10 AND 180`),
    check('park_settings_distance_range', sql`${t.outOfTurnMetres} BETWEEN 50 AND 1000`),
    check('park_settings_points_range', sql`${t.pointsPerRuleBreak} BETWEEN 1 AND 50`),
    check('park_settings_appeal_range', sql`${t.appealWindowDays} BETWEEN 1 AND 30`),
    check('park_settings_capacity_range', sql`${t.sessionCapacity} BETWEEN 1 AND 500`),
  ],
)

/** One speed limit per zone; every road in the zone uses it. */
export const speedZones = pgTable(
  'speed_zones',
  {
    zoneId: uuid('zone_id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 40 }).notNull().unique(),
    speedLimit: smallint('speed_limit').notNull(), // km/h
  },
  (t) => [check('speed_zones_speed_limit_range', sql`${t.speedLimit} BETWEEN 5 AND 80`)],
)

export const roadSegments = pgTable(
  'road_segments',
  {
    segmentId: uuid('segment_id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 80 }).notNull(),
    geom: lineString('geom').notNull(),
    zoneId: uuid('zone_id')
      .notNull()
      .references(() => speedZones.zoneId, { onDelete: 'restrict' }),
  },
  (t) => [
    // GiST is the index type for geometry; it makes "which segment is near this point?" fast.
    index('road_segments_geom_gist').using('gist', t.geom),
    index('road_segments_zone_id_idx').on(t.zoneId),
  ],
)

export const speciesRules = pgTable(
  'species_rules',
  {
    speciesRuleId: uuid('species_rule_id').primaryKey().defaultRandom(),
    species: varchar('species', { length: 60 }).notNull().unique(),
    defaultCap: smallint('default_cap').notNull(), // jeeps allowed at a sighting at once
    viewMinutes: smallint('view_minutes').notNull(), // length of each jeep's viewing turn
    sensitive: boolean('sensitive').notNull().default(false), // exact location hidden until your turn
  },
  (t) => [
    check('species_rules_default_cap_range', sql`${t.defaultCap} BETWEEN 1 AND 10`),
    check('species_rules_view_minutes_range', sql`${t.viewMinutes} BETWEEN 1 AND 30`),
  ],
)

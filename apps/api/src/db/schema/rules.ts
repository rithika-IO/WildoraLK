import { sql } from 'drizzle-orm'
import { boolean, check, index, pgTable, smallint, uuid, varchar } from 'drizzle-orm/pg-core'
import { lineString } from './postgis.ts'

// Park rules managed by admins in the admin console and sent to phones in the park pack.

export const roadSegments = pgTable(
  'road_segments',
  {
    segmentId: uuid('segment_id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 80 }).notNull(),
    geom: lineString('geom').notNull(),
    zone: varchar('zone', { length: 40 }).notNull(),
    speedLimit: smallint('speed_limit').notNull(), // km/h
  },
  (t) => [
    // GiST is the index type for geometry; it makes "which segment is near this point?" fast.
    index('road_segments_geom_gist').using('gist', t.geom),
    check('road_segments_speed_limit_range', sql`${t.speedLimit} BETWEEN 5 AND 80`),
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
    check('species_rules_default_cap_positive', sql`${t.defaultCap} > 0`),
    check('species_rules_view_minutes_positive', sql`${t.viewMinutes} > 0`),
  ],
)

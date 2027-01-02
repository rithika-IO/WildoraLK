import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { point } from './postgis.ts'
import { roadSegments, speciesRules } from './rules.ts'
import { safariSessions, sessionBookings } from './sessions.ts'

// M2: Sightings and queue engine (US09, US10, US11, US13, US14, US16)

export const sightings = pgTable(
  'sightings',
  {
    sightingId: uuid('sighting_id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => safariSessions.sessionId, { onDelete: 'restrict' }),
    speciesRuleId: uuid('species_rule_id')
      .notNull()
      .references(() => speciesRules.speciesRuleId, { onDelete: 'restrict' }),
    roadSegmentId: uuid('road_segment_id')
      .notNull()
      .references(() => roadSegments.segmentId, { onDelete: 'restrict' }),
    // Snapped point on the nearest road segment (WGS 84, lon lat)
    location: point('location').notNull(),
    zone: varchar('zone', { length: 40 }).notNull(),
    cap: smallint('cap').notNull(),
    viewMinutes: smallint('view_minutes').notNull(),
    sensitive: boolean('sensitive').notNull().default(false),
    // 'active' | 'closed'
    status: varchar('status', { length: 20 }).notNull().default('active'),
    // 'online' | 'timetable' (for dead-spot mode in US13)
    mode: varchar('mode', { length: 20 }).notNull().default('online'),
    // US16 offline idempotency & original timestamp
    clientId: uuid('client_id').unique(),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    index('sightings_location_gist').using('gist', t.location),
    index('sightings_status_zone_idx').on(t.status, t.zone),
    index('sightings_session_idx').on(t.sessionId),
    check('sightings_cap_positive', sql`${t.cap} > 0`),
    check('sightings_view_minutes_positive', sql`${t.viewMinutes} > 0`),
  ],
)

export const queueEntries = pgTable(
  'queue_entries',
  {
    entryId: uuid('entry_id').primaryKey().defaultRandom(),
    sightingId: uuid('sighting_id')
      .notNull()
      .references(() => sightings.sightingId, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => sessionBookings.bookingId, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    // 'waiting' | 'called' | 'viewing' | 'left' | 'skipped'
    status: varchar('status', { length: 20 }).notNull().default('waiting'),
    turnStart: timestamp('turn_start', { withTimezone: true }),
    turnEnd: timestamp('turn_end', { withTimezone: true }),
    calledAt: timestamp('called_at', { withTimezone: true }),
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    leftAt: timestamp('left_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('queue_entries_sighting_position_uq').on(t.sightingId, t.position),
    index('queue_entries_booking_status_idx').on(t.bookingId, t.status),
    check('queue_entries_position_positive', sql`${t.position} > 0`),
  ],
)

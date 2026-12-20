import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  pgTable,
  smallint,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { driverProfiles, vehicles } from './access.ts'
import { bookingStatus, sessionSlot, sessionStatus } from './enums.ts'

// M1: park sessions and jeep bookings. The ERD calls this entity "Session"; the table is named
// safari_sessions so it is never confused with login sessions when authentication is added.

export const safariSessions = pgTable(
  'safari_sessions',
  {
    sessionId: uuid('session_id').primaryKey().defaultRandom(),
    date: date('date', { mode: 'string' }).notNull(),
    slot: sessionSlot('slot').notNull(),
    block: varchar('block', { length: 40 }).notNull(), // park block, e.g. "Block 1"
    capacity: smallint('capacity').notNull(), // maximum jeeps allowed in this session
    status: sessionStatus('status').notNull().default('open'),
  },
  (t) => [
    unique('safari_sessions_date_slot_block_key').on(t.date, t.slot, t.block),
    check('safari_sessions_capacity_positive', sql`${t.capacity} > 0`),
  ],
)

export const sessionBookings = pgTable(
  'session_bookings',
  {
    bookingId: uuid('booking_id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => safariSessions.sessionId, { onDelete: 'restrict' }),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => driverProfiles.driverId, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.vehicleId, { onDelete: 'restrict' }),
    status: bookingStatus('status').notNull().default('booked'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('session_bookings_driver_id_idx').on(t.driverId),
    index('session_bookings_vehicle_id_idx').on(t.vehicleId),
    // Partial unique indexes: a driver (or a jeep) can hold only ONE active booking per session,
    // but cancelled bookings are ignored, so they can book again after cancelling.
    uniqueIndex('session_bookings_one_active_per_driver')
      .on(t.sessionId, t.driverId)
      .where(sql`status <> 'cancelled'`),
    uniqueIndex('session_bookings_one_active_per_vehicle')
      .on(t.sessionId, t.vehicleId)
      .where(sql`status <> 'cancelled'`),
  ],
)

import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { licenceStatus, operatorStatus, userRole } from './enums.ts'

// M1: who can use WildoraLK. Matches the User, Operator, DriverProfile and Vehicle entities
// in the CW1 ERD. Changes from the ERD: conduct_score lives on driver_profiles, not operators;
// drivers sign in with phone + one-time code, so they have no password and no required email
// (US01).

export const users = pgTable(
  'users',
  {
    userId: uuid('user_id').primaryKey().defaultRandom(),
    role: userRole('role').notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    // Optional for drivers: they sign up with name, phone, licence and permit only (D-01).
    email: varchar('email', { length: 254 }).unique(),
    phone: varchar('phone', { length: 20 }).unique(), // optional: visitors may sign up by email only
    passwordHash: text('password_hash'), // null for drivers (phone + one-time code)
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Emails are stored lowercase so "Nimal@x.com" and "nimal@x.com" cannot be two accounts.
    check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
    // Visitors and admins sign in with a password; drivers sign in with their phone.
    check(
      'users_password_unless_driver',
      sql`${t.role} = 'driver' OR ${t.passwordHash} IS NOT NULL`,
    ),
    check('users_driver_has_phone', sql`${t.role} <> 'driver' OR ${t.phone} IS NOT NULL`),
    check('users_email_unless_driver', sql`${t.role} = 'driver' OR ${t.email} IS NOT NULL`),
  ],
)

export const operators = pgTable(
  'operators',
  {
    operatorId: uuid('operator_id').primaryKey().defaultRandom(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.userId, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    permitNo: varchar('permit_no', { length: 40 }).notNull().unique(),
    status: operatorStatus('status').notNull().default('pending'),
    version: integer('version').notNull().default(1), // +1 per edit, see records.ts in shared
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // PostgreSQL does not index foreign keys automatically; joins and deletes need these.
  (t) => [index('operators_owner_user_id_idx').on(t.ownerUserId)],
)

export const driverProfiles = pgTable(
  'driver_profiles',
  {
    driverId: uuid('driver_id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique() // one driver profile per user account
      .references(() => users.userId, { onDelete: 'cascade' }),
    operatorId: uuid('operator_id').references(() => operators.operatorId, {
      onDelete: 'set null',
    }),
    licenceNo: varchar('licence_no', { length: 40 }).notNull().unique(),
    // Jeep permit number as typed at sign-up; the admin checks it and links the matching jeep.
    jeepPermitNo: varchar('jeep_permit_no', { length: 40 }),
    // The jeep this driver books sessions with, linked by the admin at approval (US02).
    vehicleId: uuid('vehicle_id').references(() => vehicles.vehicleId, { onDelete: 'set null' }),
    licenceStatus: licenceStatus('licence_status').notNull().default('pending'),
    // Read from the licence card by the admin during verification (US02), so unknown until then.
    licenceExpiry: date('licence_expiry', { mode: 'string' }),
    verifiedBy: uuid('verified_by').references(() => users.userId, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    // Why a licence was rejected or suspended; shown to the driver (US02 criterion 3).
    statusReason: text('status_reason'),
    // 0 to 100, starts at 100. Lowered by conduct entries (M3), restored by successful appeals.
    conductScore: numeric('conduct_score', { precision: 5, scale: 2 }).notNull().default('100'),
    version: integer('version').notNull().default(1), // +1 per admin edit of the record
    // When these details joined the admin queue. Differs from created_at after a rejected driver
    // resubmits: they go to the back of the queue, not to their old place (A-02, oldest first).
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // The admin queue filters by status and sorts by submission time.
    index('driver_profiles_status_submitted_idx').on(t.licenceStatus, t.submittedAt),
    index('driver_profiles_operator_id_idx').on(t.operatorId),
    index('driver_profiles_vehicle_id_idx').on(t.vehicleId),
    // Rejected or suspended licences must say why. Written as "pending or approved" because a
    // brand-new enum value ('suspended') cannot be used in the migration that adds it.
    check(
      'driver_profiles_reason_when_refused',
      sql`${t.licenceStatus} IN ('pending', 'approved') OR ${t.statusReason} IS NOT NULL`,
    ),
    // An approved (or later suspended) licence must have a recorded expiry date.
    check(
      'driver_profiles_expiry_once_approved',
      sql`${t.licenceStatus} IN ('pending', 'rejected') OR ${t.licenceExpiry} IS NOT NULL`,
    ),
    check('driver_profiles_conduct_score_range', sql`${t.conductScore} BETWEEN 0 AND 100`),
    // An approved or rejected licence must record which admin made the decision, and when.
    check(
      'driver_profiles_decision_recorded',
      sql`${t.licenceStatus} = 'pending' OR (${t.verifiedBy} IS NOT NULL AND ${t.verifiedAt} IS NOT NULL)`,
    ),
  ],
)

export const vehicles = pgTable(
  'vehicles',
  {
    vehicleId: uuid('vehicle_id').primaryKey().defaultRandom(),
    // null = an independent driver's own jeep (the operator is optional at sign-up, D-01).
    operatorId: uuid('operator_id').references(() => operators.operatorId, {
      onDelete: 'restrict',
    }),
    regNo: varchar('reg_no', { length: 20 }).notNull().unique(),
    // One permit per jeep, so a driver's permit number points to exactly one jeep (US02).
    permitNo: varchar('permit_no', { length: 40 }).notNull().unique(),
    seats: smallint('seats').notNull(),
    // Set when a jeep is sold or scrapped. It is never deleted: old bookings point to it.
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('vehicles_operator_id_idx').on(t.operatorId),
    check('vehicles_seats_range', sql`${t.seats} BETWEEN 1 AND 12`),
  ],
)

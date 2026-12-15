import {
  BOOKING_STATUSES,
  LICENCE_STATUSES,
  OPERATOR_STATUSES,
  SESSION_SLOTS,
  SESSION_STATUSES,
  USER_ROLES,
} from '@wildoralk/shared'
import { pgEnum } from 'drizzle-orm/pg-core'

// PostgreSQL enum types, built from the shared arrays (single source of truth).
// Adding a value later means editing the array in packages/shared and generating a migration.
export const userRole = pgEnum('user_role', USER_ROLES)
export const licenceStatus = pgEnum('licence_status', LICENCE_STATUSES)
export const operatorStatus = pgEnum('operator_status', OPERATOR_STATUSES)
export const sessionSlot = pgEnum('session_slot', SESSION_SLOTS)
export const sessionStatus = pgEnum('session_status', SESSION_STATUSES)
export const bookingStatus = pgEnum('booking_status', BOOKING_STATUSES)

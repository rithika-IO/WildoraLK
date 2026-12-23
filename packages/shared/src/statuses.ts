/**
 * Allowed values for every status-like field in the M1 tables. The database enums are built
 * from these arrays, and the apps import the same arrays for dropdowns and validation, so a
 * value can never exist in one place but not the other.
 */

/**
 * A driver's licence goes through admin verification before the driver can use driver features.
 * Only 'approved' drivers may book sessions or see the sighting board (US01, US02).
 */
export const LICENCE_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const
export type LicenceStatus = (typeof LICENCE_STATUSES)[number]

/** A safari operator (jeep company) is verified by an admin before it is listed to visitors. */
export const OPERATOR_STATUSES = ['pending', 'active', 'suspended'] as const
export type OperatorStatus = (typeof OPERATOR_STATUSES)[number]

/** Yala runs two park sessions a day. */
export const SESSION_SLOTS = ['morning', 'afternoon'] as const
export type SessionSlot = (typeof SESSION_SLOTS)[number]

/** Whether drivers can still book a park session. "Full" is calculated from capacity, not stored. */
export const SESSION_STATUSES = ['open', 'closed', 'cancelled'] as const
export type SessionStatus = (typeof SESSION_STATUSES)[number]

/** A driver's booking of one jeep into one park session. */
export const BOOKING_STATUSES = ['booked', 'cancelled', 'completed'] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

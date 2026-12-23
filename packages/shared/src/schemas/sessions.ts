import { z } from 'zod'
import { SESSION_SLOTS, SESSION_STATUSES, type SessionSlot } from '../statuses.ts'

// US03: park sessions and jeep bookings (D-05).

/** Drivers can book from today up to 6 days ahead. */
export const BOOKING_WINDOW_DAYS = 7

/**
 * When each session starts, in Sri Lankan time. After this moment a session can no longer be
 * booked or cancelled. ASSUMPTION until the park office confirms: change it here only.
 */
export const SESSION_START_TIMES: Record<SessionSlot, string> = {
  morning: '06:00',
  afternoon: '14:00',
}

/** The exact moment a session starts. Sri Lanka is always UTC+05:30 (no daylight saving). */
export function sessionStartsAt(date: string, slot: SessionSlot): Date {
  return new Date(`${date}T${SESSION_START_TIMES[slot]}:00+05:30`)
}

export const sessionsQuerySchema = z.object({ date: z.iso.date('Use a date like 2026-12-31.') })

export const parkSessionSchema = z.object({
  sessionId: z.uuid(),
  date: z.iso.date(),
  slot: z.enum(SESSION_SLOTS),
  block: z.string(),
  startsAt: z.iso.datetime(),
  status: z.enum(SESSION_STATUSES),
  capacity: z.number().int(),
  placesLeft: z.number().int().min(0),
  /** This driver's active booking in the session, or null. */
  myBookingId: z.uuid().nullable(),
})

export type ParkSession = z.infer<typeof parkSessionSchema>

/** GET /api/v1/sessions?date=2026-12-31 */
export const sessionsResponseSchema = z
  .object({ date: z.iso.date(), sessions: z.array(parkSessionSchema) })
  .meta({ id: 'SessionsForDate' })

export type SessionsResponse = z.infer<typeof sessionsResponseSchema>

export const bookingSchema = z
  .object({
    bookingId: z.uuid(),
    sessionId: z.uuid(),
    date: z.iso.date(),
    slot: z.enum(SESSION_SLOTS),
    block: z.string(),
    startsAt: z.iso.datetime(),
    jeepRegNo: z.string(),
  })
  .meta({ id: 'Booking' })

export type Booking = z.infer<typeof bookingSchema>

import {
  BOOKING_WINDOW_DAYS,
  colomboDate,
  sessionStartsAt,
  type Booking,
  type SessionsResponse,
} from '@wildoralk/shared'
import type { Logger } from 'pino'
import { uniqueViolation } from '../../db/errors.ts'
import { AppError, conflict, notFound } from '../../lib/errors.ts'
import type { BookingFacts, SessionsRepository } from './sessions.repository.ts'

export interface SessionsServiceDeps {
  sessions: SessionsRepository
  logger: Logger
  now?: () => Date
}

const alreadyBooked = () =>
  new AppError(409, 'ALREADY_BOOKED', 'You already have a place in this session.')
const jeepTaken = () =>
  new AppError(409, 'ALREADY_BOOKED', 'Another driver has already booked your jeep here.')
const sessionClosed = (message: string) => new AppError(409, 'SESSION_CLOSED', message)

/**
 * All booking rules in one pure function: facts in, "allowed" out, or an error that says why
 * not. No database here, so every rule is tested in milliseconds.
 */
export function checkBooking(facts: BookingFacts, now: Date) {
  const { driver, session } = facts
  if (!session) throw notFound('Session not found.')
  if (driver?.licenceStatus !== 'approved') {
    throw new AppError(403, 'LICENCE_NOT_APPROVED', 'Your licence is not approved.')
  }
  if (!driver.vehicleId) throw conflict('No jeep is linked to your account. Contact the team.')
  if (facts.jeepRetired) throw conflict('Your jeep is no longer in use. Contact the team.')
  if (session.status !== 'open') throw sessionClosed(`This session is ${session.status}.`)
  if (sessionStartsAt(session.date, session.slot) <= now) {
    throw sessionClosed('This session has already started.')
  }
  if (session.date > colomboDate(now, BOOKING_WINDOW_DAYS - 1)) {
    throw sessionClosed('This session is not open for booking yet.')
  }
  // Dates written YYYY-MM-DD compare correctly as text.
  if (!driver.licenceExpiry || driver.licenceExpiry < session.date) {
    throw conflict('Your licence expires before this session. Renew it to book this day.')
  }
  // "Already booked" comes before "full": in a full session it is the more useful answer.
  if (facts.driverHasBooking) throw alreadyBooked()
  if (facts.jeepHasBooking) throw jeepTaken()
  if (facts.activeBookings >= session.capacity) {
    throw new AppError(409, 'SESSION_FULL', 'This session is full. Choose another session.')
  }
  return { driverId: driver.driverId, vehicleId: driver.vehicleId }
}

export function createSessionsService({
  sessions,
  logger,
  now = () => new Date(),
}: SessionsServiceDeps) {
  return {
    findLicenceStatus: (userId: string) => sessions.findLicenceStatus(userId),

    async listForDate(userId: string, date: string): Promise<SessionsResponse> {
      const last = colomboDate(now(), BOOKING_WINDOW_DAYS - 1)
      if (date < colomboDate(now()) || date > last) {
        const message = `Choose a date from today to ${last}.`
        throw new AppError(400, 'VALIDATION_FAILED', message, [{ path: 'date', message }])
      }
      await sessions.ensureSessions(date)
      return { date, sessions: await sessions.listByDate(date, userId) }
    },

    async book(userId: string, sessionId: string): Promise<Booking> {
      let bookingId: string
      try {
        bookingId = await sessions.book(userId, sessionId, (facts) => checkBooking(facts, now()))
      } catch (error) {
        // The lock already prevents these; the unique indexes are the last line of defence.
        const constraint = uniqueViolation(error)
        if (constraint === 'session_bookings_one_active_per_driver') throw alreadyBooked()
        if (constraint === 'session_bookings_one_active_per_vehicle') throw jeepTaken()
        throw error
      }
      logger.info({ userId, sessionId, bookingId }, 'Session booked')
      const created = await sessions.findOwnBooking(userId, bookingId)
      if (!created) throw new Error('The new booking could not be read back')
      return created.booking
    },

    listMine: (userId: string): Promise<Booking[]> => sessions.listUpcoming(userId, now()),

    async cancel(userId: string, bookingId: string): Promise<void> {
      const found = await sessions.findOwnBooking(userId, bookingId)
      if (!found) throw notFound('Booking not found.')
      if (found.status === 'cancelled') return // a repeated tap has nothing left to do
      if (found.status === 'completed' || new Date(found.booking.startsAt) <= now()) {
        throw sessionClosed('This session has already started, so it cannot be cancelled.')
      }
      await sessions.cancel(bookingId)
      logger.info({ userId, bookingId }, 'Booking cancelled')
    },
  }
}

export type SessionsService = ReturnType<typeof createSessionsService>

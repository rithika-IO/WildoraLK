import {
  colomboDate,
  SESSION_SLOTS,
  sessionStartsAt,
  type Booking,
  type LicenceStatus,
  type ParkSession,
  type SessionSlot,
  type SessionStatus,
} from '@wildoralk/shared'
import { and, asc, count, eq, gte, inArray, ne, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import {
  driverProfiles,
  parkSettings,
  safariSessions,
  sessionBookings,
  vehicles,
} from '../../db/schema/index.ts'

/** The block of the sessions that are created automatically. */
export const SESSION_BLOCK = 'Block 1'

/** A transaction, as Drizzle passes it to db.transaction(async (tx) => ...). */
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Everything the booking rules need, read while the rows are locked. */
export interface BookingFacts {
  driver: {
    driverId: string
    vehicleId: string | null
    licenceStatus: LicenceStatus
    licenceExpiry: string | null
  } | null
  session: { date: string; slot: SessionSlot; status: SessionStatus; capacity: number } | null
  activeBookings: number
  jeepRetired: boolean
  driverHasBooking: boolean
  jeepHasBooking: boolean
}

/** Cancelled bookings do not take a place; booked and completed ones do. */
const active = ne(sessionBookings.status, 'cancelled')

/** A driver's bookings for sessions that have not started. */
export async function findFutureBookings(tx: Transaction, driverId: string, at: Date) {
  const rows = await tx
    .select({
      bookingId: sessionBookings.bookingId,
      date: safariSessions.date,
      slot: safariSessions.slot,
    })
    .from(sessionBookings)
    .innerJoin(safariSessions, eq(safariSessions.sessionId, sessionBookings.sessionId))
    .where(
      and(
        eq(sessionBookings.driverId, driverId),
        eq(sessionBookings.status, 'booked'),
        gte(safariSessions.date, colomboDate(at)),
      ),
    )
  return rows.filter((row) => sessionStartsAt(row.date, row.slot) > at)
}

async function updateFutureBookings(
  tx: Transaction,
  driverId: string,
  at: Date,
  change: { status: 'cancelled' } | { vehicleId: string },
) {
  const ids = (await findFutureBookings(tx, driverId, at)).map((row) => row.bookingId)
  if (ids.length === 0) return 0
  const updated = await tx
    .update(sessionBookings)
    .set(change)
    .where(and(inArray(sessionBookings.bookingId, ids), eq(sessionBookings.status, 'booked')))
    .returning({ bookingId: sessionBookings.bookingId })
  return updated.length
}

/**
 * These two take a transaction because they belong to a bigger change (a suspension, or a new
 * jeep for the driver): either everything is saved or nothing is. Both return how many
 * bookings they changed.
 */
export const cancelFutureBookings = (tx: Transaction, driverId: string, at: Date) =>
  updateFutureBookings(tx, driverId, at, { status: 'cancelled' })

/** Breaks a UNIQUE index, and so saves nothing, if the new jeep is already booked in one. */
export const moveFutureBookings = (
  tx: Transaction,
  driverId: string,
  vehicleId: string,
  at: Date,
) => updateFutureBookings(tx, driverId, at, { vehicleId })

/** Database access for park sessions and bookings (US03). */
export function createSessionsRepository(db: Database) {
  const bookingColumns = {
    bookingId: sessionBookings.bookingId,
    sessionId: sessionBookings.sessionId,
    date: safariSessions.date,
    slot: safariSessions.slot,
    block: safariSessions.block,
    jeepRegNo: vehicles.regNo,
  }

  function selectBookings() {
    return db
      .select({ ...bookingColumns, status: sessionBookings.status })
      .from(sessionBookings)
      .innerJoin(safariSessions, eq(safariSessions.sessionId, sessionBookings.sessionId))
      .innerJoin(vehicles, eq(vehicles.vehicleId, sessionBookings.vehicleId))
      .innerJoin(driverProfiles, eq(driverProfiles.driverId, sessionBookings.driverId))
  }

  const toBooking = (row: Omit<Booking, 'startsAt'>): Booking => ({
    bookingId: row.bookingId,
    sessionId: row.sessionId,
    date: row.date,
    slot: row.slot,
    block: row.block,
    jeepRegNo: row.jeepRegNo,
    startsAt: sessionStartsAt(row.date, row.slot).toISOString(),
  })

  return {
    async findLicenceStatus(userId: string): Promise<LicenceStatus | null> {
      const [row] = await db
        .select({ status: driverProfiles.licenceStatus })
        .from(driverProfiles)
        .where(eq(driverProfiles.userId, userId))
      return row?.status ?? null
    },

    /**
     * Makes sure the two daily sessions exist, with the capacity from the park rules (US18).
     * ON CONFLICT DO NOTHING makes it safe to call any number of times, even at the same moment.
     */
    async ensureSessions(date: string): Promise<void> {
      const inBlock = and(eq(safariSessions.date, date), eq(safariSessions.block, SESSION_BLOCK))
      if ((await db.$count(safariSessions, inBlock)) >= SESSION_SLOTS.length) return

      await db.transaction(async (tx) => {
        // FOR SHARE: a capacity change being saved right now finishes first, so a new session
        // can never be created with the old value and then missed by that change.
        const [rules] = await tx
          .select({ capacity: parkSettings.sessionCapacity })
          .from(parkSettings)
          .for('share')
        if (!rules) throw new Error('park_settings is empty: run npm run db:migrate')
        await tx
          .insert(safariSessions)
          .values(SESSION_SLOTS.map((slot) => ({ date, slot, block: SESSION_BLOCK, ...rules })))
          .onConflictDoNothing()
      })
    },

    /** One query for all sessions of a day, with the places left counted by the database. */
    async listByDate(date: string, userId: string): Promise<ParkSession[]> {
      const mine = sql<string | null>`(array_agg(${sessionBookings.bookingId}) filter (
        where ${driverProfiles.userId} = ${userId}))[1]`
      const rows = await db
        .select({
          sessionId: safariSessions.sessionId,
          date: safariSessions.date,
          slot: safariSessions.slot,
          block: safariSessions.block,
          status: safariSessions.status,
          capacity: safariSessions.capacity,
          taken: count(sessionBookings.bookingId),
          myBookingId: mine,
        })
        .from(safariSessions)
        .leftJoin(
          sessionBookings,
          and(eq(sessionBookings.sessionId, safariSessions.sessionId), active),
        )
        .leftJoin(driverProfiles, eq(driverProfiles.driverId, sessionBookings.driverId))
        .where(eq(safariSessions.date, date))
        .groupBy(safariSessions.sessionId)
        .orderBy(asc(safariSessions.slot), asc(safariSessions.block))
      return rows.map(({ taken, ...row }) => ({
        ...row,
        startsAt: sessionStartsAt(row.date, row.slot).toISOString(),
        placesLeft: Math.max(0, row.capacity - taken),
      }))
    },

    /**
     * Books a place without ever overbooking.
     *
     * The problem: with 1 place left, two requests can both count "29 of 30" and both insert.
     * The solution: SELECT ... FOR UPDATE locks the session row. The second request waits at
     * that line until the first one commits, and then counts 30.
     *
     * The driver's row is locked too (FOR SHARE), so a suspension cannot slip in between the
     * check and the insert. `check` holds the rules; it throws to refuse the booking.
     */
    async book(
      userId: string,
      sessionId: string,
      check: (facts: BookingFacts) => { driverId: string; vehicleId: string },
    ): Promise<string> {
      return db.transaction(async (tx) => {
        const [driver] = await tx
          .select({
            driverId: driverProfiles.driverId,
            vehicleId: driverProfiles.vehicleId,
            licenceStatus: driverProfiles.licenceStatus,
            licenceExpiry: driverProfiles.licenceExpiry,
          })
          .from(driverProfiles)
          .where(eq(driverProfiles.userId, userId))
          .for('share')
        // The jeep too, so it cannot be retired in between.
        const [jeep] = driver?.vehicleId
          ? await tx
              .select({ retiredAt: vehicles.retiredAt })
              .from(vehicles)
              .where(eq(vehicles.vehicleId, driver.vehicleId))
              .for('share')
          : []
        const [session] = await tx
          .select({
            date: safariSessions.date,
            slot: safariSessions.slot,
            status: safariSessions.status,
            capacity: safariSessions.capacity,
          })
          .from(safariSessions)
          .where(eq(safariSessions.sessionId, sessionId))
          .for('update')
        // A separate query after the lock, so it sees bookings that were committed meanwhile.
        const bookings = await tx
          .select({ driverId: sessionBookings.driverId, vehicleId: sessionBookings.vehicleId })
          .from(sessionBookings)
          .where(and(eq(sessionBookings.sessionId, sessionId), active))

        const allowed = check({
          driver: driver ?? null,
          session: session ?? null,
          activeBookings: bookings.length,
          jeepRetired: Boolean(jeep?.retiredAt),
          driverHasBooking: bookings.some((b) => b.driverId === driver?.driverId),
          jeepHasBooking: bookings.some((b) => b.vehicleId === driver?.vehicleId),
        })
        const [created] = await tx
          .insert(sessionBookings)
          .values({ sessionId, ...allowed })
          .returning({ bookingId: sessionBookings.bookingId })
        if (!created) throw new Error('Insert into session_bookings returned no row')
        return created.bookingId
      })
    },

    /** Only ever returns the caller's own booking, so ids of other drivers reveal nothing. */
    async findOwnBooking(userId: string, bookingId: string) {
      const [row] = await selectBookings().where(
        and(eq(sessionBookings.bookingId, bookingId), eq(driverProfiles.userId, userId)),
      )
      return row ? { booking: toBooking(row), status: row.status } : null
    },

    async listUpcoming(userId: string, now: Date): Promise<Booking[]> {
      const rows = await selectBookings()
        .where(
          and(
            eq(driverProfiles.userId, userId),
            eq(sessionBookings.status, 'booked'),
            gte(safariSessions.date, colomboDate(now)),
          ),
        )
        .orderBy(asc(safariSessions.date), asc(safariSessions.slot))
      return rows.map(toBooking).filter((booking) => new Date(booking.startsAt) > now)
    },

    /** The place is free again at once, because cancelled bookings are not counted. */
    async cancel(bookingId: string): Promise<void> {
      await db
        .update(sessionBookings)
        .set({ status: 'cancelled' })
        .where(and(eq(sessionBookings.bookingId, bookingId), eq(sessionBookings.status, 'booked')))
    },
  }
}

export type SessionsRepository = ReturnType<typeof createSessionsRepository>

import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import { createAccessTokens } from '../src/modules/auth/accessTokens.ts'
import type {
  BookingFacts,
  SessionsRepository,
} from '../src/modules/sessions/sessions.repository.ts'
import { checkBooking, createSessionsService } from '../src/modules/sessions/sessions.service.ts'

// 24 Dec, 13:00 in Sri Lanka: today's morning session has started, the afternoon one has not.
const NOW = new Date('2026-12-24T07:30:00Z')
const SESSION = '00000000-0000-4000-8000-000000000901'
const BOOKING = '00000000-0000-4000-8000-000000000902'

const facts: BookingFacts = {
  driver: {
    driverId: 'driver',
    vehicleId: 'jeep',
    licenceStatus: 'approved',
    licenceExpiry: '2027-12-31',
  },
  session: { date: '2026-12-25', slot: 'morning', status: 'open', capacity: 30 },
  activeBookings: 29,
  driverHasBooking: false,
  jeepHasBooking: false,
  jeepRetired: false,
}
type Change = {
  driver?: Partial<NonNullable<BookingFacts['driver']>>
  session?: Partial<NonNullable<BookingFacts['session']>>
} & Partial<Omit<BookingFacts, 'driver' | 'session'>>
const change = ({ driver, session, ...rest }: Change): BookingFacts => ({
  ...facts,
  ...rest,
  driver: { ...facts.driver!, ...driver },
  session: { ...facts.session!, ...session },
})

describe('checkBooking (US03 rules)', () => {
  it('allows the last free place', () => {
    expect(checkBooking(facts, NOW)).toEqual({ driverId: 'driver', vehicleId: 'jeep' })
  })

  it.each<[string, Change, object]>([
    ['TC105: a full session', { activeBookings: 30 }, { status: 409, code: 'SESSION_FULL' }],
    ['a second booking', { driverHasBooking: true }, { code: 'ALREADY_BOOKED' }],
    ['a retired jeep', { jeepRetired: true }, { code: 'CONFLICT' }],
    ['a jeep someone else booked', { jeepHasBooking: true }, { code: 'ALREADY_BOOKED' }],
    ['a suspended driver', { driver: { licenceStatus: 'suspended' } }, { status: 403 }],
    ['a driver without a jeep', { driver: { vehicleId: null } }, { code: 'CONFLICT' }],
    ['a closed session', { session: { status: 'closed' } }, { code: 'SESSION_CLOSED' }],
    ['a session that has started', { session: { date: '2026-12-24' } }, { code: 'SESSION_CLOSED' }],
    ['a day beyond the window', { session: { date: '2026-12-31' } }, { code: 'SESSION_CLOSED' }],
    [
      'a licence that expires the day before',
      { driver: { licenceExpiry: '2026-12-24' } },
      { code: 'CONFLICT' },
    ],
  ])('refuses %s', (_name, difference, error) => {
    expect(() => checkBooking(change(difference), NOW)).toThrow(expect.objectContaining(error))
  })

  it('allows the edges: today before the start, the last day, expiry on the day itself', () => {
    const today = change({ session: { date: '2026-12-24', slot: 'afternoon' } })
    const lastDay = change({ session: { date: '2026-12-30' } })
    const expiry = change({ driver: { licenceExpiry: '2026-12-25' } })
    for (const allowed of [today, lastDay, expiry]) {
      expect(() => checkBooking(allowed, NOW)).not.toThrow()
    }
  })

  it('an unknown session is a 404', () => {
    expect(() => checkBooking({ ...facts, session: null }, NOW)).toThrow('Session not found.')
  })
})

/** A repository with one booking that starts at `startsAt`. */
function world(startsAt: string, status: 'booked' | 'cancelled' | 'completed' = 'booked') {
  const cancelled: string[] = []
  let failWith: unknown
  const sessions: SessionsRepository = {
    findLicenceStatus: async (userId) => (userId === 'approved' ? 'approved' : 'pending'),
    ensureSessions: async () => undefined,
    listByDate: async () => [],
    listUpcoming: async () => [],
    async book() {
      throw failWith
    },
    findOwnBooking: async (userId, bookingId) =>
      userId === 'approved' && bookingId === BOOKING
        ? {
            status,
            booking: {
              bookingId,
              sessionId: SESSION,
              date: '2026-12-25',
              slot: 'morning',
              block: 'Block 1',
              jeepRegNo: 'WP-1',
              startsAt,
            },
          }
        : null,
    async cancel(id) {
      cancelled.push(id)
    },
  }
  const service = createSessionsService({
    sessions,
    logger: pino({ level: 'silent' }),
    now: () => NOW,
  })
  const failBookingWith = (error: unknown) => {
    failWith = error
  }
  return { service, cancelled, failBookingWith }
}

describe('sessions service', () => {
  const future = '2026-12-25T00:30:00.000Z'

  it('cancels before the start, but not at or after it', async () => {
    const before = world(future)
    await before.service.cancel('approved', BOOKING)
    expect(before.cancelled).toEqual([BOOKING])

    const started = world(NOW.toISOString())
    await expect(started.service.cancel('approved', BOOKING)).rejects.toMatchObject({
      code: 'SESSION_CLOSED',
    })
    expect(started.cancelled).toEqual([])
  })

  it('cancelling twice is harmless, and another driver gets a 404', async () => {
    await expect(world(future, 'cancelled').service.cancel('approved', BOOKING)).resolves.toBe(
      undefined,
    )
    await expect(world(future).service.cancel('someone-else', BOOKING)).rejects.toMatchObject({
      status: 404,
    })
  })

  it('only lists dates inside the booking window', async () => {
    const { service } = world(future)
    for (const date of ['2026-12-24', '2026-12-30']) {
      await expect(service.listForDate('approved', date)).resolves.toMatchObject({ date })
    }
    for (const date of ['2026-12-23', '2026-12-31']) {
      await expect(service.listForDate('approved', date)).rejects.toMatchObject({ status: 400 })
    }
  })

  it('turns unique-index errors into the same friendly answers', async () => {
    const w = world(future)
    const violation = (constraint: string) => ({ cause: { code: '23505', constraint } })
    for (const who of ['driver', 'vehicle']) {
      w.failBookingWith(violation(`session_bookings_one_active_per_${who}`))
      await expect(w.service.book('approved', SESSION)).rejects.toMatchObject({
        code: 'ALREADY_BOOKED',
      })
    }
    w.failBookingWith(new Error('database down'))
    await expect(w.service.book('approved', SESSION)).rejects.toThrow('database down')
  })
})

describe('session routes', () => {
  const accessTokens = createAccessTokens('unit-test-secret-at-least-32-characters!!')
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: [],
    sessions: { sessionsService: world('2026-12-25T00:30:00.000Z').service, accessTokens },
  })
  const get = async (path: string, userId: string, role: 'driver' | 'visitor') => {
    const { token } = await accessTokens.sign({ userId, role }, new Date())
    return request(app).get(path).set('Authorization', `Bearer ${token}`)
  }

  it('lets only approved drivers in', async () => {
    const path = '/api/v1/sessions?date=2026-12-25'
    expect((await request(app).get(path)).status).toBe(401)
    expect((await get(path, 'approved', 'visitor')).status).toBe(403)
    const pending = await get(path, 'pending', 'driver')
    expect(pending.body.error.code).toBe('LICENCE_NOT_APPROVED')
    expect((await get(path, 'approved', 'driver')).status).toBe(200)
  })

  it('rejects something that is not a date', async () => {
    expect((await get('/api/v1/sessions?date=tomorrow', 'approved', 'driver')).status).toBe(400)
  })
})

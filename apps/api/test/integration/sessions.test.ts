import { randomInt } from 'node:crypto'
import { colomboDate } from '@wildoralk/shared'
import { eq, inArray } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import {
  driverProfiles,
  safariSessions,
  sessionBookings,
  users,
  vehicles,
} from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, outbox, bearerFor } = buildRealApp()
const date = colomboDate(new Date(), 3)
const createdSessions: string[] = []
const digits = (n: number) => String(randomInt(0, 10 ** n)).padStart(n, '0')

// Remove the test sessions, so they do not show up in the driver app on a developer's machine.
afterAll(async () => {
  if (createdSessions.length > 0) {
    await db.delete(sessionBookings).where(inArray(sessionBookings.sessionId, createdSessions))
    await db.delete(safariSessions).where(inArray(safariSessions.sessionId, createdSessions))
  }
  await pool.end()
})

async function newSession(capacity: number, onDate = date) {
  const [row] = await db
    .insert(safariSessions)
    .values({ date: onDate, slot: 'morning', block: `Test ${digits(8)}`, capacity })
    .returning({ sessionId: safariSessions.sessionId })
  if (!row) throw new Error('Session missing')
  createdSessions.push(row.sessionId)
  return row.sessionId
}

/** An approved driver with their own jeep, or with someone else's. */
async function newDriver(sharedJeep?: string) {
  const id = digits(8)
  const [user] = await db
    .insert(users)
    .values({ role: 'driver', fullName: `Booking Driver ${id}`, phone: `+9470${digits(7)}` })
    .returning({ userId: users.userId, phone: users.phone })
  if (!user) throw new Error('User missing')
  let vehicleId = sharedJeep
  if (!vehicleId) {
    const [jeep] = await db
      .insert(vehicles)
      .values({ regNo: `BK-${id}`, permitNo: `BKP-${id}`, seats: 6 })
      .returning({ vehicleId: vehicles.vehicleId })
    vehicleId = jeep!.vehicleId
  }
  const [profile] = await db
    .insert(driverProfiles)
    .values({
      userId: user.userId,
      licenceNo: `BKL-${id}`,
      jeepPermitNo: `BKP-${id}`,
      vehicleId,
      licenceStatus: 'approved',
      licenceExpiry: colomboDate(new Date(), 300),
      verifiedBy: SEED_IDS.users.admin,
      verifiedAt: new Date(),
    })
    .returning({ driverId: driverProfiles.driverId })
  return {
    ...user,
    driverId: profile!.driverId,
    vehicleId,
    reviewed: { licenceNo: `BKL-${id}`, jeepPermitNo: `BKP-${id}` },
    auth: await bearerFor(user.userId),
  }
}

type Driver = Awaited<ReturnType<typeof newDriver>>
const book = (driver: Driver, sessionId: string) =>
  request(app).post(`/api/v1/sessions/${sessionId}/bookings`).set('Authorization', driver.auth)
const cancel = (driver: Driver, bookingId: string) =>
  request(app).delete(`/api/v1/drivers/me/bookings/${bookingId}`).set('Authorization', driver.auth)
async function view(driver: Driver, sessionId: string) {
  const res = await request(app)
    .get('/api/v1/sessions')
    .query({ date })
    .set('Authorization', driver.auth)
  return res.body.sessions.find((s: { sessionId: string }) => s.sessionId === sessionId)
}
const suspend = async (driver: Driver) =>
  request(app)
    .patch(`/api/v1/admin/licence-requests/${driver.driverId}`)
    .set('Authorization', await bearerFor(SEED_IDS.users.admin))
    .send({ decision: 'suspend', reviewed: driver.reviewed, reason: 'Repeated speeding.' })

describe('US03 session booking (real database)', () => {
  it('book, see one place fewer, cancel, and the place is free again', async () => {
    const [driver, other, sessionId] = [await newDriver(), await newDriver(), await newSession(5)]
    const booked = await book(driver, sessionId)
    expect(booked.status).toBe(201)
    const { bookingId } = booked.body
    expect(await view(driver, sessionId)).toMatchObject({ placesLeft: 4, myBookingId: bookingId })
    expect(await view(other, sessionId)).toMatchObject({ placesLeft: 4, myBookingId: null })

    const mine = await request(app)
      .get('/api/v1/drivers/me/bookings')
      .set('Authorization', driver.auth)
    expect(mine.body).toEqual([booked.body])

    expect((await cancel(other, bookingId)).status).toBe(404) // not theirs
    expect((await cancel(driver, bookingId)).status).toBe(204)
    expect(await view(driver, sessionId)).toMatchObject({ placesLeft: 5, myBookingId: null })
    expect((await book(driver, sessionId)).status).toBe(201) // can change their mind
  })

  it('TC105: a full session blocks the booking and shows 0 places left', async () => {
    const [first, second, sessionId] = [await newDriver(), await newDriver(), await newSession(1)]
    expect((await book(first, sessionId)).status).toBe(201)
    const res = await book(second, sessionId)
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('SESSION_FULL')
    expect(await view(second, sessionId)).toMatchObject({ placesLeft: 0 })
  })

  it('10 drivers want the last 3 places at the same moment: exactly 3 get one', async () => {
    const sessionId = await newSession(3)
    const drivers = await Promise.all(Array.from({ length: 10 }, () => newDriver()))
    const responses = await Promise.all(drivers.map((driver) => book(driver, sessionId)))
    expect(responses.filter((r) => r.status === 201)).toHaveLength(3)
    expect(responses.filter((r) => r.body.error?.code === 'SESSION_FULL')).toHaveLength(7)
    const rows = await db
      .select()
      .from(sessionBookings)
      .where(eq(sessionBookings.sessionId, sessionId))
    expect(rows).toHaveLength(3)
  })

  it('a double tap books once; two drivers cannot bring the same jeep', async () => {
    const [driver, sessionId] = [await newDriver(), await newSession(5)]
    const taps = await Promise.all([book(driver, sessionId), book(driver, sessionId)])
    expect(taps.map((r) => r.status).sort()).toEqual([201, 409])

    const partner = await newDriver(driver.vehicleId)
    const res = await book(partner, sessionId)
    expect(res.body.error).toMatchObject({
      code: 'ALREADY_BOOKED',
      message: expect.stringContaining('your jeep'),
    })
  })

  it('suspension cancels future bookings, frees the place, and keeps past ones', async () => {
    const [driver, other] = [await newDriver(), await newDriver()]
    const sessionId = await newSession(1)
    const past = await newSession(5, colomboDate(new Date(), -1))
    await book(driver, sessionId)
    await db
      .insert(sessionBookings)
      .values({ sessionId: past, driverId: driver.driverId, vehicleId: driver.vehicleId })

    expect((await suspend(driver)).status).toBe(200)
    const rows = await db
      .select({ sessionId: sessionBookings.sessionId, status: sessionBookings.status })
      .from(sessionBookings)
      .where(eq(sessionBookings.driverId, driver.driverId))
    expect(rows).toEqual(
      expect.arrayContaining([
        { sessionId, status: 'cancelled' },
        { sessionId: past, status: 'booked' },
      ]),
    )
    expect(outbox.filter((m) => m.phone === driver.phone).at(-1)?.message).toContain('(1)')
    expect((await book(driver, sessionId)).body.error.code).toBe('LICENCE_NOT_APPROVED')
    expect((await book(other, sessionId)).status).toBe(201)
  })

  it('booking and suspension at the same moment never leave a suspended driver booked', async () => {
    for (let i = 0; i < 5; i++) {
      const [driver, sessionId] = [await newDriver(), await newSession(5)]
      const [, suspended] = await Promise.all([book(driver, sessionId), suspend(driver)])
      expect(suspended.status).toBe(200)
      const rows = await db
        .select({ status: sessionBookings.status })
        .from(sessionBookings)
        .where(eq(sessionBookings.driverId, driver.driverId))
      expect(rows.filter((row) => row.status === 'booked')).toEqual([])
    }
  })

  it('the two daily sessions are created once, however often the day is opened', async () => {
    const driver = await newDriver()
    const lastDay = colomboDate(new Date(), 6)
    const open = () =>
      request(app)
        .get('/api/v1/sessions')
        .query({ date: lastDay })
        .set('Authorization', driver.auth)
    await Promise.all([open(), open(), open()])
    const blockOne = (await open()).body.sessions.filter(
      (s: { block: string }) => s.block === 'Block 1',
    )
    expect(blockOne.map((s: { slot: string }) => s.slot)).toEqual(['morning', 'afternoon'])
  })
})

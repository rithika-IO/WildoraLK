import { randomInt } from 'node:crypto'
import {
  colomboDate,
  parkPackSchema,
  speedLimitOf,
  updateRulesRequestSchema,
  type ParkRules,
} from '@wildoralk/shared'
import { eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  driverProfiles,
  safariSessions,
  sessionBookings,
  users,
  vehicles,
} from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, bearerFor } = buildRealApp()
const digits = (n: number) => String(randomInt(0, 10 ** n)).padStart(n, '0')
const get = (path: string, auth: string) => request(app).get(path).set('Authorization', auth)
const PACK = '/api/v1/park-pack'
let admin = ''

beforeAll(async () => {
  admin = await bearerFor(SEED_IDS.users.admin)
})
afterAll(() => pool.end())

/** An approved driver without bookings. */
async function newDriver() {
  const permitNo = `PP-${digits(8)}`
  const [jeep] = await db
    .insert(vehicles)
    .values({ regNo: `PK-${digits(8)}`, permitNo, seats: 6 })
    .returning()
  const [user] = await db
    .insert(users)
    .values({ role: 'driver', fullName: `Pack Driver ${digits(6)}`, phone: `+9477${digits(7)}` })
    .returning()
  const [driver] = await db
    .insert(driverProfiles)
    .values({
      userId: user!.userId,
      licenceNo: `PL-${digits(8)}`,
      jeepPermitNo: permitNo,
      vehicleId: jeep!.vehicleId,
      licenceStatus: 'approved',
      licenceExpiry: colomboDate(new Date(), 365),
      verifiedBy: SEED_IDS.users.admin,
      verifiedAt: new Date(),
    })
    .returning()
  const { driverId } = driver!
  return { driverId, vehicleId: jeep!.vehicleId, auth: await bearerFor(user!.userId) }
}

async function book(driver: { driverId: string; vehicleId: string }, daysAhead: number) {
  const [session] = await db
    .insert(safariSessions)
    .values({
      date: colomboDate(new Date(), daysAhead),
      slot: 'morning',
      block: `Pack ${digits(9)}`,
      capacity: 5,
    })
    .returning()
  const [booking] = await db
    .insert(sessionBookings)
    .values({
      sessionId: session!.sessionId,
      driverId: driver.driverId,
      vehicleId: driver.vehicleId,
    })
    .returning()
  return booking!.bookingId
}

describe('US08 park pack (real database)', () => {
  it('is for approved drivers only', async () => {
    const pending = await bearerFor(SEED_IDS.users.pendingDriver)
    for (const path of [PACK, `${PACK}/version`]) {
      expect((await request(app).get(path)).status).toBe(401)
      expect((await get(path, admin)).status).toBe(403)
      expect((await get(path, pending)).body.error.code).toBe('LICENCE_NOT_APPROVED')
    }
  })

  it('needs a booking for today or later; past and cancelled ones do not count', async () => {
    const driver = await newDriver()
    await book(driver, -1)
    const cancelled = await book(driver, 1)
    await db
      .update(sessionBookings)
      .set({ status: 'cancelled' })
      .where(eq(sessionBookings.bookingId, cancelled))
    const refused = await get(PACK, driver.auth)
    expect(refused.status).toBe(409)
    expect(refused.body.error.message).toContain('Book a session first')
    // The version check still works, so the app can always say whether a pack is old.
    expect((await get(`${PACK}/version`, driver.auth)).status).toBe(200)

    await book(driver, 0) // today, even if the session has started: the driver is at the gate
    expect((await get(PACK, driver.auth)).status).toBe(200)
  })

  it('holds the roads as GeoJSON, their limits, the species rules and the version', async () => {
    const driver = await newDriver()
    await book(driver, 1)
    const res = await get(PACK, driver.auth).set('Accept-Encoding', 'gzip')
    expect(res.headers['content-encoding']).toBe('gzip')
    const pack = parkPackSchema.parse(res.body)
    const road = pack.roads.features[0]!
    const [longitude, latitude] = road.geometry.coordinates[0]!
    expect(longitude).toBeCloseTo(81.5, 0) // longitude first: Yala is near 6.4 N, 81.5 E
    expect(latitude).toBeCloseTo(6.4, 0)
    for (const { properties } of pack.roads.features) {
      expect(speedLimitOf(pack, properties.segmentId)).toBeGreaterThan(0)
    }
    expect(pack.species.map((s) => s.species)).toContain('Leopard')
    const version = await get(`${PACK}/version`, driver.auth)
    expect(version.body).toEqual({ park: pack.park, format: pack.format, version: pack.version })
  })

  it('a speed limit changed by an admin is in the next pack, with a higher version', async () => {
    const driver = await newDriver()
    await book(driver, 1)
    const load = async () => (await get('/api/v1/admin/rules', admin)).body as ParkRules
    const save = (rules: ParkRules) =>
      request(app)
        .put('/api/v1/admin/rules')
        .set('Authorization', admin)
        .send(updateRulesRequestSchema.parse(rules))
    const before = parkPackSchema.parse((await get(PACK, driver.auth)).body)
    const original = await load()

    const changed = structuredClone(original)
    changed.zones[0]!.speedLimit = original.zones[0]!.speedLimit === 80 ? 79 : 80
    expect((await save(changed)).status).toBe(200)
    const after = parkPackSchema.parse((await get(PACK, driver.auth)).body)
    expect(after.version).toBe(before.version + 1)
    expect(after.zones[0]!.speedLimit).toBe(changed.zones[0]!.speedLimit)

    await save({ ...original, version: (await load()).version }) // put the rules back
  })

  it('never mixes an old version number with new rules, even while an admin is saving', async () => {
    const driver = await newDriver()
    await book(driver, 1)
    const original = (await get('/api/v1/admin/rules', admin)).body as ParkRules
    const limitAt = new Map<number, number>([[original.version, original.zones[0]!.speedLimit]])
    let saving = true
    const packs: { version: number; limit: number }[] = []
    const reader = async () => {
      while (saving) {
        const { body } = await get(PACK, driver.auth)
        packs.push({ version: body.version, limit: body.zones[0].speedLimit })
      }
    }
    const readers = [reader(), reader(), reader()]
    let rules = original
    for (let i = 0; i < 12; i++) {
      const next = structuredClone(rules)
      next.zones[0]!.speedLimit = 30 + i
      const res = await request(app)
        .put('/api/v1/admin/rules')
        .set('Authorization', admin)
        .send(updateRulesRequestSchema.parse(next))
      rules = res.body
      limitAt.set(rules.version, 30 + i)
    }
    saving = false
    await Promise.all(readers)
    expect(packs.length).toBeGreaterThan(5)
    for (const pack of packs) expect(pack.limit).toBe(limitAt.get(pack.version))

    await request(app)
      .put('/api/v1/admin/rules')
      .set('Authorization', admin)
      .send(updateRulesRequestSchema.parse({ ...original, version: rules.version }))
  })
})

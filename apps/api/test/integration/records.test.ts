import { randomInt } from 'node:crypto'
import { colomboDate, type DriverRecord, type VehicleRecord } from '@wildoralk/shared'
import { and, eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  auditLogs,
  driverProfiles,
  operators,
  safariSessions,
  sessionBookings,
  users,
  vehicles,
} from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, authService, users: usersRepository, bearerFor } = buildRealApp()
const digits = (n: number) => String(randomInt(0, 10 ** n)).padStart(n, '0')
const expiry = colomboDate(new Date(), 365)
let admin = ''

beforeAll(async () => {
  admin = await bearerFor(SEED_IDS.users.admin)
})
afterAll(() => pool.end())

const get = (path: string) => request(app).get(`/api/v1/admin/${path}`).set('Authorization', admin)
const put = (path: string, body: object) =>
  request(app).put(`/api/v1/admin/${path}`).set('Authorization', admin).send(body)
const post = (path: string, body: object) =>
  request(app).post(`/api/v1/admin/${path}`).set('Authorization', admin).send(body)

async function newJeep(operatorId: string | null = null) {
  const jeep = { regNo: `REC-${digits(8)}`, permitNo: `RP-${digits(8)}`, seats: 6, operatorId }
  const res = await post('vehicles', jeep)
  expect(res.status).toBe(201)
  return { ...jeep, vehicleId: res.body.vehicleId as string }
}

/** An approved driver with their own jeep, straight in the database. */
async function newDriver() {
  const jeep = await newJeep()
  const phone = `+9477${digits(7)}`
  const [user] = await db
    .insert(users)
    .values({ role: 'driver', fullName: `Record Driver ${digits(6)}`, phone })
    .returning()
  const [profile] = await db
    .insert(driverProfiles)
    .values({
      userId: user!.userId,
      licenceNo: `RL-${digits(8)}`,
      jeepPermitNo: jeep.permitNo,
      vehicleId: jeep.vehicleId,
      licenceStatus: 'approved',
      licenceExpiry: expiry,
      verifiedBy: SEED_IDS.users.admin,
      verifiedAt: new Date(),
    })
    .returning()
  return { userId: user!.userId, driverId: profile!.driverId, phone, jeep }
}

const driverRecord = async (id: string) => (await get(`drivers/${id}`)).body as DriverRecord
const vehicleRecord = async (id: string) => (await get(`vehicles/${id}`)).body as VehicleRecord

/** The record as an edit request, with some fields changed. */
async function editDriver(id: string, change: object) {
  const { version, fullName, phone, licenceExpiry, jeep } = await driverRecord(id)
  return { version, fullName, phone, licenceExpiry, jeepRegNo: jeep?.regNo ?? null, ...change }
}
async function editVehicle(id: string, change: object) {
  const { version, regNo, permitNo, seats, operator, retired } = await vehicleRecord(id)
  const operatorId = operator?.operatorId ?? null
  return { version, regNo, permitNo, seats, operatorId, retired, ...change }
}

/** A session in its own block with bookings already in it. */
async function sessionWith(daysAhead: number, bookings: { driverId: string; vehicleId: string }[]) {
  const [session] = await db
    .insert(safariSessions)
    .values({
      date: colomboDate(new Date(), daysAhead),
      slot: 'morning',
      block: `Records ${digits(9)}`,
      capacity: 10,
    })
    .returning()
  const { sessionId } = session!
  await db.insert(sessionBookings).values(bookings.map((b) => ({ sessionId, ...b })))
  return sessionId
}
const jeepBooked = async (sessionId: string, driverId: string) => {
  const [row] = await db
    .select({ vehicleId: sessionBookings.vehicleId })
    .from(sessionBookings)
    .where(and(eq(sessionBookings.sessionId, sessionId), eq(sessionBookings.driverId, driverId)))
  return row?.vehicleId
}
const auditFor = (targetId: string) =>
  db.select().from(auditLogs).where(eq(auditLogs.targetId, targetId))

describe('US02 records (real database)', () => {
  it('US02 criterion 5: only admins reach any of the records', async () => {
    const driver = await bearerFor(SEED_IDS.users.approvedDriver)
    for (const path of ['drivers', 'vehicles', 'operators', 'operator-options']) {
      const url = `/api/v1/admin/${path}`
      expect((await request(app).get(url)).status).toBe(401)
      expect((await request(app).get(url).set('Authorization', driver)).status).toBe(403)
    }
  })

  it('lists and searches drivers, jeeps and operators, one page at a time', async () => {
    const d = await newDriver()
    const { fullName } = await driverRecord(d.driverId)
    for (const search of [fullName, d.jeep.regNo, `0${d.phone.slice(3)}`]) {
      const res = await get(`drivers?search=${encodeURIComponent(search)}`)
      expect(res.body.items).toMatchObject([{ driverId: d.driverId, jeep: { retired: false } }])
      expect(res.body.total).toBe(1)
    }
    const jeeps = await get(`vehicles?search=${d.jeep.permitNo.toLowerCase()}`)
    expect(jeeps.body.items).toMatchObject([{ regNo: d.jeep.regNo, drivers: [fullName] }])

    const trails = await get('operators?search=leopard%20trails')
    expect(trails.body.items[0]).toMatchObject({ owner: { fullName: 'Saman Jayasuriya (demo)' } })
    expect(trails.body.items[0].jeepCount).toBeGreaterThanOrEqual(2)

    const [one, two] = [await get('drivers?limit=1'), await get('drivers?limit=1&page=2')]
    expect(one.body.items[0].driverId).not.toBe(two.body.items[0].driverId)
    expect((await get('drivers?search=%25')).body.total).toBe(0)
    expect((await get('drivers/not-an-id')).status).toBe(404)
  })

  it('a new jeep: moves upcoming bookings, keeps old ones, follows the operator, is logged', async () => {
    const d = await newDriver()
    const operatorId = SEED_IDS.operators.leopardTrails
    const next = await newJeep(operatorId)
    const own = { driverId: d.driverId, vehicleId: d.jeep.vehicleId }
    const [upcoming, past] = [await sessionWith(2, [own]), await sessionWith(-2, [own])]

    const res = await put(
      `drivers/${d.driverId}`,
      await editDriver(d.driverId, { jeepRegNo: next.regNo }),
    )
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      jeep: { regNo: next.regNo },
      operatorName: 'Yala Leopard Trails (demo)',
      version: 2,
    })
    // The driver sees it on their own profile (D-04).
    const me = await request(app)
      .get('/api/v1/me')
      .set('Authorization', await bearerFor(d.userId))
    expect(me.body.driver).toMatchObject({
      jeepRegNo: next.regNo,
      operatorName: 'Yala Leopard Trails (demo)',
      licenceExpiry: expiry,
      conductScore: 100,
    })
    expect(await jeepBooked(upcoming, d.driverId)).toBe(next.vehicleId)
    expect(await jeepBooked(past, d.driverId)).toBe(d.jeep.vehicleId)
    const entries = await auditFor(d.driverId)
    expect(entries).toMatchObject([
      {
        action: 'driver.updated',
        actorId: SEED_IDS.users.admin,
        oldValue: { vehicleId: d.jeep.vehicleId },
        newValue: { vehicleId: next.vehicleId, movedBookings: 1 },
      },
    ])
  })

  it('refuses a jeep already booked in the same session, and changes nothing', async () => {
    const [a, b] = [await newDriver(), await newDriver()]
    const session = await sessionWith(2, [
      { driverId: a.driverId, vehicleId: a.jeep.vehicleId },
      { driverId: b.driverId, vehicleId: b.jeep.vehicleId },
    ])
    const before = await driverRecord(a.driverId)
    const res = await put(
      `drivers/${a.driverId}`,
      await editDriver(a.driverId, { jeepRegNo: b.jeep.regNo, fullName: 'Not Saved' }),
    )
    expect(res.status).toBe(409)
    expect(res.body.error.fields[0].path).toBe('jeepRegNo')
    expect(await driverRecord(a.driverId)).toEqual(before)
    expect(await jeepBooked(session, a.driverId)).toBe(a.jeep.vehicleId)
  })

  it('a new phone number signs the driver out; a number in use is refused', async () => {
    const [d, other] = [await newDriver(), await newDriver()]
    const user = await usersRepository.findById(d.userId)
    const { refreshToken } = await authService.issueSession(user!)

    const taken = await put(
      `drivers/${d.driverId}`,
      await editDriver(d.driverId, { phone: other.phone }),
    )
    expect(taken.status).toBe(409)
    expect(taken.body.error.fields[0].path).toBe('phone')

    const same = await put(
      `drivers/${d.driverId}`,
      await editDriver(d.driverId, { fullName: 'New Name' }),
    )
    expect(same.status).toBe(200)
    const kept = await request(app).post('/api/v1/auth/refresh').send({ refreshToken })
    expect(kept.status).toBe(200)

    const local = `077${digits(7)}`
    const moved = await put(`drivers/${d.driverId}`, await editDriver(d.driverId, { phone: local }))
    expect(moved.body.phone).toBe(`+94${local.slice(1)}`)
    const refused = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: kept.body.refreshToken })
    expect(refused.status).toBe(401)
  })

  it('five admins edit one jeep at the same moment: one wins, the rest must reload', async () => {
    const jeep = await newJeep()
    const edit = await editVehicle(jeep.vehicleId, {})
    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map((seats) => put(`vehicles/${jeep.vehicleId}`, { ...edit, seats })),
    )
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409])
    expect((await vehicleRecord(jeep.vehicleId)).version).toBe(2)
  })

  it('saving without a change writes nothing', async () => {
    const jeep = await newJeep()
    const res = await put(`vehicles/${jeep.vehicleId}`, await editVehicle(jeep.vehicleId, {}))
    expect(res.body.version).toBe(1)
    expect(await auditFor(jeep.vehicleId)).toHaveLength(1) // only vehicle.created
  })

  it('a jeep edit carries its permit and operator over to its drivers', async () => {
    const d = await newDriver()
    const permitNo = `RP-${digits(8)}`
    const operatorId = SEED_IDS.operators.leopardTrails
    const url = `vehicles/${d.jeep.vehicleId}`
    expect(
      (await put(url, await editVehicle(d.jeep.vehicleId, { permitNo, operatorId }))).status,
    ).toBe(200)
    const licence = await get(`licence-requests/${d.driverId}`)
    expect(licence.body).toMatchObject({
      jeepPermitNo: permitNo,
      matchingJeep: { operator: { operatorId } },
    })
    expect((await driverRecord(d.driverId)).operatorName).toBe('Yala Leopard Trails (demo)')
  })

  it('retiring: refused while in use; afterwards nobody can be given or book the jeep', async () => {
    const d = await newDriver()
    const spare = await newJeep()
    const url = `vehicles/${d.jeep.vehicleId}`
    const inUse = await put(url, await editVehicle(d.jeep.vehicleId, { retired: true }))
    expect(inUse.status).toBe(409)
    expect(inUse.body.error.message).toContain('Record Driver')

    await put(`drivers/${d.driverId}`, await editDriver(d.driverId, { jeepRegNo: spare.regNo }))
    const retired = await put(url, await editVehicle(d.jeep.vehicleId, { retired: true }))
    expect(retired.body).toMatchObject({ retired: true, drivers: [] })
    const back = await put(
      `drivers/${d.driverId}`,
      await editDriver(d.driverId, { jeepRegNo: d.jeep.regNo }),
    )
    expect(back.status).toBe(400)

    // Even if a retired jeep were still linked, the booking itself refuses it.
    await db
      .update(vehicles)
      .set({ retiredAt: new Date() })
      .where(eq(vehicles.vehicleId, spare.vehicleId))
    // Not a seed driver: their bookings would show up in the developer's own app.
    const other = await newDriver()
    const session = await sessionWith(2, [
      { driverId: other.driverId, vehicleId: other.jeep.vehicleId },
    ])
    const booking = await request(app)
      .post(`/api/v1/sessions/${session}/bookings`)
      .set('Authorization', await bearerFor(d.userId))
    expect(booking.status).toBe(409)
    expect(booking.body.error.message).toContain('no longer in use')
  })

  it('retire and "give to a driver" at the same moment never both succeed', async () => {
    for (let round = 0; round < 8; round++) {
      const d = await newDriver()
      const spare = await newJeep()
      const [give, retire] = [
        await editDriver(d.driverId, { jeepRegNo: spare.regNo }),
        await editVehicle(spare.vehicleId, { retired: true }),
      ]
      const [given, retired] = await Promise.all([
        put(`drivers/${d.driverId}`, give),
        put(`vehicles/${spare.vehicleId}`, retire),
      ])
      expect([given.status, retired.status].filter((s) => s === 200)).toHaveLength(1)
    }
  })

  it('operators: create, find the owner by phone, edit, suspend', async () => {
    const d = await newDriver()
    const body = {
      name: 'Record Safaris',
      permitNo: `RO-${digits(8)}`,
      status: 'active',
      ownerPhone: `0${d.phone.slice(3)}`,
    }
    const created = await post('operators', body)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ jeepCount: 0, driverCount: 0, owner: { phone: d.phone } })
    expect((await post('operators', body)).body.error.fields[0].path).toBe('permitNo')
    const noOwner = await post('operators', { ...body, ownerPhone: '0700000000' })
    expect(noOwner.body.error.fields[0].path).toBe('ownerPhone')

    const id = created.body.operatorId as string
    const suspended = await put(`operators/${id}`, { ...body, version: 1, status: 'suspended' })
    expect(suspended.body).toMatchObject({ status: 'suspended', version: 2 })
    const options = await get('operator-options')
    expect(options.body.map((o: { operatorId: string }) => o.operatorId)).not.toContain(id)
    const jeep = await newJeep()
    const join = await put(
      `vehicles/${jeep.vehicleId}`,
      await editVehicle(jeep.vehicleId, { operatorId: id }),
    )
    expect(join.status).toBe(400)
    expect((await auditFor(id)).map((e) => e.action)).toEqual([
      'operator.created',
      'operator.updated',
    ])
    await db.delete(operators).where(eq(operators.operatorId, id))
  })
})

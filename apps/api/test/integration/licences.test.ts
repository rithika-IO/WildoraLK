import { randomInt } from 'node:crypto'
import { colomboDate } from '@wildoralk/shared'
import { and, eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { auditLogs, driverProfiles, vehicles } from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { createDriversRepository } from '../../src/modules/driverAuth/drivers.repository.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, outbox, bearerFor } = buildRealApp()
const drivers = createDriversRepository(db)
const base = '/api/v1/admin/licence-requests'
const checks = {
  licenceMatchesRecord: true,
  licenceNotExpired: true,
  permitMatchesJeep: true,
  identityConfirmed: true,
}
const licenceExpiry = colomboDate(new Date(), 365)
let admin = ''

beforeAll(async () => {
  admin = await bearerFor(SEED_IDS.users.admin)
})
afterAll(() => pool.end())

const digits = (n: number) => String(randomInt(0, 10 ** n)).padStart(n, '0')

/** A fresh pending driver straight in the database (sign-up itself is tested elsewhere). */
async function newDriver() {
  const details = {
    fullName: `Queue Driver ${digits(6)}`,
    phone: `+9477${digits(7)}`,
    licenceNo: `Q-${digits(8)}`,
    jeepPermitNo: `QP-${digits(8)}`,
  }
  const user = await drivers.createPendingDriver(details)
  const [row] = await db
    .select({ driverId: driverProfiles.driverId })
    .from(driverProfiles)
    .where(eq(driverProfiles.userId, user.userId))
  if (!row) throw new Error('Driver profile missing')
  const { licenceNo, jeepPermitNo } = details
  return { ...details, ...row, userId: user.userId, reviewed: { licenceNo, jeepPermitNo } }
}

const decide = (driverId: string, body: object) =>
  request(app).patch(`${base}/${driverId}`).set('Authorization', admin).send(body)
const registerJeep = (permitNo: string, operatorId: string | null = null) =>
  request(app)
    .post('/api/v1/admin/vehicles')
    .set('Authorization', admin)
    .send({ regNo: `REG-${digits(8)}`, permitNo, seats: 6, operatorId })

describe('US02 licence queue (real database)', () => {
  it('approve: needs a registered jeep, then links it, texts the driver and logs it', async () => {
    const d = await newDriver()
    const approve = { decision: 'approve', reviewed: d.reviewed, licenceExpiry, checks }

    const tooEarly = await decide(d.driverId, approve)
    expect(tooEarly.status).toBe(409)

    const operatorId = SEED_IDS.operators.leopardTrails
    const jeep = await registerJeep(d.jeepPermitNo, operatorId)
    expect(jeep.status).toBe(201)

    const res = await decide(d.driverId, approve)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      licenceStatus: 'approved',
      decidedBy: 'Admin User (demo)',
      matchingJeep: { operator: { operatorId } },
      history: [{ action: 'licence.approved', actorName: 'Admin User (demo)' }],
    })
    const [row] = await db
      .select()
      .from(driverProfiles)
      .where(eq(driverProfiles.driverId, d.driverId))
    expect(row).toMatchObject({ vehicleId: jeep.body.vehicleId, operatorId, licenceExpiry })
    expect(outbox.filter((m) => m.phone === d.phone).at(-1)?.message).toContain('approved')
  })

  it('an independent driver can be approved with a jeep that has no operator', async () => {
    const d = await newDriver()
    expect((await registerJeep(d.jeepPermitNo)).body.operator).toBeNull()
    const res = await decide(d.driverId, {
      decision: 'approve',
      reviewed: d.reviewed,
      licenceExpiry,
      checks,
    })
    expect(res.status).toBe(200)
  })

  it('five admins decide at the same moment: exactly one decision and one log entry', async () => {
    const d = await newDriver()
    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        decide(d.driverId, { decision: 'reject', reviewed: d.reviewed, reason: `Reason ${i}` }),
      ),
    )
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409])
    const entries = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.targetId, d.driverId), eq(auditLogs.action, 'licence.rejected')))
    expect(entries).toHaveLength(1)
  })

  it('refuses to approve details the admin has not seen', async () => {
    const d = await newDriver()
    await registerJeep(d.jeepPermitNo)
    const edit = await request(app)
      .put('/api/v1/drivers/me/licence')
      .set('Authorization', await bearerFor(d.userId))
      .send({ licenceNo: `Q-${digits(8)}`, jeepPermitNo: d.jeepPermitNo })
    expect(edit.status).toBe(200)
    const res = await decide(d.driverId, {
      decision: 'approve',
      reviewed: d.reviewed,
      licenceExpiry,
      checks,
    })
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain('changed while you were reviewing')
  })

  it('reject, resubmit: the driver sees the reason, then joins the back of the queue', async () => {
    const d = await newDriver()
    const waiting = await newDriver() // applied after d
    await decide(d.driverId, { decision: 'reject', reviewed: d.reviewed, reason: 'Wrong permit.' })
    const driver = await bearerFor(d.userId)
    const me = await request(app).get('/api/v1/me').set('Authorization', driver)
    expect(me.body.driver).toMatchObject({
      licenceStatus: 'rejected',
      statusReason: 'Wrong permit.',
    })

    await request(app)
      .put('/api/v1/drivers/me/licence')
      .set('Authorization', driver)
      .send(d.reviewed)
    const queue = await request(app)
      .get(base)
      .query({ search: 'Queue Driver', limit: 100 })
      .set('Authorization', admin)
    const ids = queue.body.items.map((item: { driverId: string }) => item.driverId)
    expect(ids).toContain(d.driverId)
    expect(ids.indexOf(d.driverId)).toBeGreaterThan(ids.indexOf(waiting.driverId))
  })

  it('a resubmission can never undo a suspension', async () => {
    const d = await newDriver()
    const pendingView = {
      driverId: d.driverId,
      ...d.reviewed,
      licenceStatus: 'pending' as const,
      statusReason: null,
    }
    await registerJeep(d.jeepPermitNo)
    await decide(d.driverId, { decision: 'approve', reviewed: d.reviewed, licenceExpiry, checks })
    const suspended = await decide(d.driverId, {
      decision: 'suspend',
      reviewed: d.reviewed,
      reason: 'Repeated speeding.',
    })
    expect(suspended.body.licenceStatus).toBe('suspended')
    // The driver's app read "pending" long ago; its late write must change nothing.
    await expect(drivers.resubmit(d.userId, pendingView, d.reviewed)).resolves.toBe(false)
    const after = await request(app).get(`${base}/${d.driverId}`).set('Authorization', admin)
    expect(after.body).toMatchObject({
      licenceStatus: 'suspended',
      statusReason: 'Repeated speeding.',
      history: [
        { action: 'licence.suspended', reason: 'Repeated speeding.' },
        { action: 'licence.approved' },
      ],
    })
  })

  it('searches by name, permit and a phone typed the local way; % is not a wildcard', async () => {
    const d = await newDriver()
    const search = async (text: string) => {
      const res = await request(app).get(base).query({ search: text }).set('Authorization', admin)
      return res.body as { total: number; items: { driverId: string }[] }
    }
    for (const text of [d.fullName.toLowerCase(), d.jeepPermitNo, `0${d.phone.slice(3)}`]) {
      expect((await search(text)).items[0]?.driverId).toBe(d.driverId)
    }
    expect((await search('%')).total).toBe(0)
  })

  it('pages do not overlap, and the counts cover every status', async () => {
    await newDriver()
    await newDriver()
    const page = (n: number) =>
      request(app).get(base).query({ page: n, limit: 1 }).set('Authorization', admin)
    const [one, two] = [await page(1), await page(2)]
    expect(one.body.items[0].driverId).not.toBe(two.body.items[0].driverId)
    expect(one.body.total).toBe(one.body.counts.pending)
    expect(Object.keys(one.body.counts)).toEqual(['pending', 'approved', 'rejected', 'suspended'])
  })

  it('one permit number belongs to one jeep', async () => {
    const permit = `QP-${digits(8)}`
    expect((await registerJeep(permit)).status).toBe(201)
    expect((await registerJeep(permit)).status).toBe(409)
    expect(await db.select().from(vehicles).where(eq(vehicles.permitNo, permit))).toHaveLength(1)
  })
})

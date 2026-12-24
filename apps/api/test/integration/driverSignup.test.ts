import { randomInt } from 'node:crypto'
import { and, count, eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { auditLogs, driverProfiles, users as usersTable } from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, authService, users, lastCodeFor } = buildRealApp()
afterAll(() => pool.end())

// The database is not wiped between runs, so every test uses new numbers.
const randomDigits = (n: number) =>
  randomInt(0, 10 ** n)
    .toString()
    .padStart(n, '0')
const newPhone = () => `+9477${randomDigits(7)}`
const newLicence = () => `IT-${randomDigits(8)}`

function form(overrides: Record<string, string> = {}) {
  return {
    fullName: 'Integration Driver',
    phone: newPhone(),
    licenceNo: newLicence(),
    jeepPermitNo: 'IT-PERMIT-1',
    ...overrides,
  }
}

describe('US01 driver sign-up (real database)', () => {
  it('TC101: sign up, enter the texted code, and see a pending licence', async () => {
    const details = form()
    const reg = await request(app).post('/api/v1/auth/driver/register').send(details)
    expect(reg.status).toBe(201)

    const [profile] = await db
      .select({ status: driverProfiles.licenceStatus })
      .from(driverProfiles)
      .where(eq(driverProfiles.licenceNo, details.licenceNo))
    expect(profile?.status).toBe('pending')

    const signIn = await request(app)
      .post('/api/v1/auth/driver/verify-code')
      .send({ phone: details.phone, code: lastCodeFor(details.phone) })
    expect(signIn.status).toBe(200)

    const me = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${signIn.body.accessToken}`)
    expect(me.body).toMatchObject({
      user: { role: 'driver', email: null, phone: details.phone },
      driver: { licenceNo: details.licenceNo, licenceStatus: 'pending', statusReason: null },
    })
  })

  it('TC102: an already registered licence is refused and no account is created', async () => {
    const [before] = await db.select({ n: count() }).from(usersTable)
    const res = await request(app)
      .post('/api/v1/auth/driver/register')
      .send(form({ licenceNo: 'demo-lic-0002' })) // the approved seed driver's, in lowercase
    expect(res.status).toBe(409)
    expect(res.body.error).toMatchObject({
      code: 'LICENCE_TAKEN',
      message: 'This licence is already registered. Try logging in instead.',
    })
    const [after] = await db.select({ n: count() }).from(usersTable)
    expect(after?.n).toBe(before?.n)
  })

  it('five sign-ups with the same licence at the same moment: exactly one wins', async () => {
    const licenceNo = newLicence()
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post('/api/v1/auth/driver/register').send(form({ licenceNo })),
      ),
    )
    const statuses = responses.map((r) => r.status).sort()
    expect(statuses).toEqual([201, 409, 409, 409, 409])
    const [rows] = await db
      .select({ n: count() })
      .from(driverProfiles)
      .where(eq(driverProfiles.licenceNo, licenceNo))
    expect(rows?.n).toBe(1)
  })

  it('the same correct code sent twice at once signs in only once', async () => {
    const details = form()
    await request(app).post('/api/v1/auth/driver/register').send(details)
    const code = lastCodeFor(details.phone)
    const [a, b] = await Promise.all([
      request(app).post('/api/v1/auth/driver/verify-code').send({ phone: details.phone, code }),
      request(app).post('/api/v1/auth/driver/verify-code').send({ phone: details.phone, code }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 400])
  })

  it('a code is stored only as a hash', async () => {
    const details = form()
    await request(app).post('/api/v1/auth/driver/register').send(details)
    const code = lastCodeFor(details.phone)
    const { rows } = await pool.query<{ code_hash: string }>(
      'SELECT code_hash FROM login_codes WHERE phone = $1',
      [details.phone],
    )
    expect(rows[0]?.code_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(rows[0]?.code_hash).not.toContain(code)
  })
})

describe('US01 resubmission after a rejection (real database)', () => {
  it('moves the licence back to pending and writes an audit entry', async () => {
    // Put the seeded rejected driver back in the rejected state, in case an earlier run changed it.
    await db
      .update(driverProfiles)
      .set({
        licenceStatus: 'rejected',
        statusReason: 'Permit does not match.',
        verifiedBy: SEED_IDS.users.admin,
        verifiedAt: new Date(),
      })
      .where(eq(driverProfiles.driverId, SEED_IDS.drivers.rejected))
    const user = await users.findById(SEED_IDS.users.rejectedDriver)
    if (!user) throw new Error('Seed user missing: run npm run db:seed')
    const { session } = await authService.issueSession(user)

    const res = await request(app)
      .put('/api/v1/drivers/me/licence')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ licenceNo: 'DEMO-LIC-0006', jeepPermitNo: 'demo-vp-003' })
    expect(res.status).toBe(200)
    expect(res.body.driver).toMatchObject({
      jeepPermitNo: 'DEMO-VP-003',
      licenceStatus: 'pending',
      statusReason: null,
    })

    const [entry] = await db
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.targetId, SEED_IDS.drivers.rejected),
          eq(auditLogs.action, 'licence.resubmitted'),
        ),
      )
    expect(entry?.action).toBe('licence.resubmitted')
  })

  it('a visitor cannot use the driver endpoint', async () => {
    const user = await users.findById(SEED_IDS.users.visitor)
    if (!user) throw new Error('Seed user missing')
    const { session } = await authService.issueSession(user)
    const res = await request(app)
      .put('/api/v1/drivers/me/licence')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ licenceNo: 'DEMO-LIC-9999', jeepPermitNo: 'DEMO-VP-001' })
    expect(res.status).toBe(403)
  })
})

describe('database rules from migration 0003', () => {
  it('a visitor still needs an email; a driver does not', async () => {
    await expect(
      pool.query(
        "INSERT INTO users (role, full_name, password_hash) VALUES ('visitor', 'No Email', 'x')",
      ),
    ).rejects.toThrow(/users_email_unless_driver/)
  })

  it('an approved licence needs an expiry date', async () => {
    await expect(
      pool.query('UPDATE driver_profiles SET licence_expiry = NULL WHERE driver_id = $1', [
        SEED_IDS.drivers.approved,
      ]),
    ).rejects.toThrow(/driver_profiles_expiry_once_approved/)
  })
})

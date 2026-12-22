import { randomInt } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { auditLogs, users } from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, passwordAuthService } = buildRealApp()
afterAll(() => pool.end())

// Seeded visitors and admins share this development password (see db/seed/index.ts).
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'wildora-dev-password'
const newEmail = () => `it-${randomInt(0, 1e9)}@example.com`

/** The refresh cookie from a response, as "name=value" for the next request. */
const cookieFrom = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0] ?? ''

describe('visitors (real database, real Argon2)', () => {
  it('sign up, then the cookie alone keeps them signed in (refresh) and /me works', async () => {
    const email = newEmail()
    const signUp = await request(app)
      .post('/api/v1/auth/visitor/register')
      .send({ fullName: 'Ana Silva', email, password: 'tea at the yala gate' })
    expect(signUp.status).toBe(201)
    expect(signUp.body.refreshToken).toBeUndefined()

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieFrom(signUp))
    expect(refreshed.status).toBe(200)

    const me = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
    expect(me.body).toMatchObject({ user: { role: 'visitor', email }, driver: null })

    const [row] = await db
      .select({ hash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
    expect(row?.hash).toMatch(/^\$argon2id\$/)
  })

  it('the same email in different case is one account: 409 EMAIL_TAKEN', async () => {
    const res = await request(app).post('/api/v1/auth/visitor/register').send({
      fullName: 'Copy',
      email: 'VISITOR@wildoralk.test',
      password: 'another long password',
    })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('EMAIL_TAKEN')
  })

  it('the seeded visitor signs in; a wrong password gets the generic answer', async () => {
    const ok = await request(app)
      .post('/api/v1/auth/visitor/login')
      .send({ email: 'visitor@wildoralk.test', password: SEED_PASSWORD })
    expect(ok.status).toBe(200)
    const wrong = await request(app)
      .post('/api/v1/auth/visitor/login')
      .send({ email: 'visitor@wildoralk.test', password: 'not the password' })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error.message).toBe('Email or password is incorrect.')
  })

  it('a seeded driver with an email but no password cannot use visitor sign-in', async () => {
    const res = await request(app)
      .post('/api/v1/auth/visitor/login')
      .send({ email: 'driver.approved@wildoralk.test', password: SEED_PASSWORD })
    expect(res.status).toBe(401)
  })
})

describe('admins (real database)', () => {
  it('admin sign-in succeeds and is written to the audit log', async () => {
    const res = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: 'admin@wildoralk.test', password: SEED_PASSWORD })
    expect(res.status).toBe(200)
    expect(res.body.user.role).toBe('admin')
    const entries = await db
      .select({ id: auditLogs.logId })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'admin.login'), eq(auditLogs.actorId, SEED_IDS.users.admin)))
    expect(entries.length).toBeGreaterThan(0)
  })

  it('the visitor password does not open the admin console', async () => {
    const res = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: 'visitor@wildoralk.test', password: SEED_PASSWORD })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('createAdmin (used by npm run admin:create) makes an admin who can sign in', async () => {
    const email = newEmail()
    await passwordAuthService.createAdmin({
      fullName: 'New Admin',
      email,
      password: 'a long admin passphrase',
    })
    const res = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email, password: 'a long admin passphrase' })
    expect(res.status).toBe(200)
  })
})

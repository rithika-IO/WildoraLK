import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, authService, users } = buildRealApp()
afterAll(() => pool.end())

async function sessionFor(userId: string) {
  const user = await users.findById(userId)
  if (!user) throw new Error('Seed user missing: run npm run db:seed')
  return authService.issueSession(user)
}

describe('refresh tokens (real database)', () => {
  it('mobile: rotates the refresh token on every use, sent in the body', async () => {
    const first = await sessionFor(SEED_IDS.users.approvedDriver)

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
    expect(res.status).toBe(200)
    expect(res.body.accessToken).toEqual(expect.any(String))
    expect(res.body.refreshToken).toEqual(expect.any(String))
    expect(res.body.refreshToken).not.toBe(first.refreshToken)
    expect(res.headers['set-cookie']).toBeUndefined() // mobile gets no cookie
  })

  it('web: reads and sets the httpOnly cookie, never puts the token in the body', async () => {
    const first = await sessionFor(SEED_IDS.users.visitor)

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `wildora_refresh=${first.refreshToken}`)
    expect(res.status).toBe(200)
    expect(res.body.refreshToken).toBeUndefined()
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toContain('wildora_refresh=')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Path=/api/v1/auth')
    expect(cookie).toContain('SameSite=Lax')
  })

  it('reuse of an old refresh token revokes every session of that user', async () => {
    const first = await sessionFor(SEED_IDS.users.visitor)
    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
    expect(rotated.status).toBe(200)

    // An attacker replays the old (already used) token...
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
    expect(replay.status).toBe(401)

    // ...so the legitimate user's newer token is revoked too and they must sign in again.
    const victim = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken })
    expect(victim.status).toBe(401)
  })

  it('logout revokes the token', async () => {
    const session = await sessionFor(SEED_IDS.users.admin)
    const out = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: session.refreshToken })
    expect(out.status).toBe(204)
    const after = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.refreshToken })
    expect(after.status).toBe(401)
  })

  it('rejects an unknown refresh token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'x'.repeat(43) })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })
})

describe('GET /api/v1/me (real database)', () => {
  it('returns a pending driver with their licence status', async () => {
    const { session } = await sessionFor(SEED_IDS.users.pendingDriver)
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ role: 'driver', email: 'driver.pending@wildoralk.test' })
    expect(res.body.driver).toMatchObject({ licenceStatus: 'pending', statusReason: null })
  })

  it('returns driver: null for a visitor', async () => {
    const { session } = await sessionFor(SEED_IDS.users.visitor)
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
    expect(res.status).toBe(200)
    expect(res.body.driver).toBeNull()
  })

  it('requires a token', async () => {
    expect((await request(app).get('/api/v1/me')).status).toBe(401)
  })
})

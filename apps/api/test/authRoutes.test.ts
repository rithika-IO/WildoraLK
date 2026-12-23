import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import { fakes, visitor } from './fakes/auth.ts'

/** The real routes, controller and cookie handling, running on in-memory repositories. */
function setup() {
  const { service, accessTokens, rows } = fakes()
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: ['http://localhost:5173'],
    auth: { authService: service, accessTokens, secureCookies: true },
  })
  return { app, service, rows }
}

describe('auth routes', () => {
  it('POST /auth/refresh via cookie sets a Secure, httpOnly cookie in production mode', async () => {
    const { app, service } = setup()
    const issued = await service.issueSession(visitor)
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `wildora_refresh=${issued.refreshToken}`)

    expect(res.status).toBe(200)
    expect(res.body.refreshToken).toBeUndefined()
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/Secure/)
  })

  it('POST /auth/refresh via body answers in the body (driver app)', async () => {
    const { app, service } = setup()
    const issued = await service.issueSession(visitor)
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: issued.refreshToken })
    expect(res.status).toBe(200)
    expect(res.body.refreshToken).toEqual(expect.any(String))
  })

  it('POST /auth/refresh without any token is 401', async () => {
    const { app } = setup()
    const res = await request(app).post('/api/v1/auth/refresh')
    expect(res.status).toBe(401)
  })

  it('POST /auth/refresh rejects a malformed body with field errors', async () => {
    const { app } = setup()
    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: 'short' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_FAILED')
    expect(res.body.error.fields[0].path).toBe('refreshToken')
  })

  it('POST /auth/logout clears the cookie and revokes the token', async () => {
    const { app, service, rows } = setup()
    const issued = await service.issueSession(visitor)
    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `wildora_refresh=${issued.refreshToken}`)
    expect(res.status).toBe(204)
    expect(String(res.headers['set-cookie'])).toMatch(/wildora_refresh=;/)
    expect(rows[0]?.revokedAt).not.toBeNull()
  })

  it('GET /me returns the signed-in user', async () => {
    const { app, service } = setup()
    const { session } = await service.issueSession(visitor)
    const res = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ user: visitor, driver: null })
  })
})

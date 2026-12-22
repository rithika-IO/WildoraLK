import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import type { PasswordAuthRateLimits } from '../src/modules/passwordAuth/passwordAuth.routes.ts'
import { passwordAuthWorld } from './fakes/passwordAuth.ts'

function setup(rateLimits: PasswordAuthRateLimits | false = false) {
  const world = passwordAuthWorld()
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: [],
    passwordAuth: { passwordAuthService: world.service, secureCookies: true, rateLimits },
  })
  return { app, world }
}

const ana = { fullName: 'Ana Silva', email: 'Ana@Example.com', password: 'tea at the yala gate' }

describe('visitor and admin sign-in routes', () => {
  it('register: 201, refresh token ONLY in a Secure httpOnly cookie, never in the body', async () => {
    const { app } = setup()
    const res = await request(app).post('/api/v1/auth/visitor/register').send(ana)
    expect(res.status).toBe(201)
    expect(res.body.user.email).toBe('ana@example.com')
    expect(res.body.refreshToken).toBeUndefined()
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/wildora_refresh=.+; Max-Age=2592000;.*HttpOnly; Secure; SameSite=Lax/)
  })

  it('register: a short password is refused with the field named', async () => {
    const { app } = setup()
    const res = await request(app)
      .post('/api/v1/auth/visitor/register')
      .send({ ...ana, password: 'short' })
    expect(res.status).toBe(400)
    expect(res.body.error.fields).toEqual([
      { path: 'password', message: 'Use at least 15 characters. A short sentence works well.' },
    ])
  })

  it('login: 401 INVALID_CREDENTIALS and no cookie on a wrong password', async () => {
    const { app } = setup()
    await request(app).post('/api/v1/auth/visitor/register').send(ana)
    const res = await request(app)
      .post('/api/v1/auth/visitor/login')
      .send({ email: ana.email, password: 'wrong' })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('admin login is limited to 5 tries per window per IP', async () => {
    const tight = { windowMinutes: 15, limit: 5 }
    const { app } = setup({ visitorRegister: tight, visitorLogin: tight, adminLogin: tight })
    const statuses: number[] = []
    for (let i = 0; i < 6; i++) {
      const res = await request(app)
        .post('/api/v1/auth/admin/login')
        .send({ email: 'admin@wildoralk.test', password: 'guess' })
      statuses.push(res.status)
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
  })
})

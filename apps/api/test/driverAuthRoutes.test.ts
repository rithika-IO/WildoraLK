import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import { createAccessTokens } from '../src/modules/auth/accessTokens.ts'
import type { DriverAuthRateLimits } from '../src/modules/driverAuth/driverAuth.routes.ts'
import { driverAuthWorld } from './fakes/driverAuth.ts'

function setup(rateLimits: DriverAuthRateLimits | false = false) {
  const world = driverAuthWorld()
  const accessTokens = createAccessTokens('unit-test-secret-at-least-32-characters!!')
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: [],
    driverAuth: { driverAuthService: world.service, accessTokens, rateLimits },
  })
  return { app, world, accessTokens }
}

const form = {
  fullName: 'Nuwan Bandara',
  phone: '077 123 4567',
  licenceNo: 'dwc-0042',
  jeepPermitNo: 'yp 118',
}

describe('driver sign-in routes', () => {
  it('register: 201, normalised phone, then verify-code returns the refresh token in the body', async () => {
    const { app, world } = setup()
    const reg = await request(app).post('/api/v1/auth/driver/register').send(form)
    expect(reg.status).toBe(201)
    expect(reg.body.phone).toBe('+94771234567')
    expect(world.profiles[0]).toMatchObject({ licenceNo: 'DWC-0042', jeepPermitNo: 'YP118' })

    const res = await request(app)
      .post('/api/v1/auth/driver/verify-code')
      .send({ phone: '0771234567', code: world.lastCodeFor('+94771234567') })
    expect(res.status).toBe(200)
    expect(res.body.refreshToken).toEqual(expect.any(String))
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('register: lists every invalid field', async () => {
    const { app } = setup()
    const res = await request(app)
      .post('/api/v1/auth/driver/register')
      .send({ fullName: '', phone: '123', licenceNo: '', jeepPermitNo: '' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_FAILED')
    expect(res.body.error.fields.map((f: { path: string }) => f.path)).toEqual(
      expect.arrayContaining(['fullName', 'phone', 'licenceNo', 'jeepPermitNo']),
    )
  })

  it('request-code: 202 for any valid number', async () => {
    const { app } = setup()
    const res = await request(app)
      .post('/api/v1/auth/driver/request-code')
      .send({ phone: '0770001111' })
    expect(res.status).toBe(202)
  })

  it('resubmit needs a signed-in driver', async () => {
    const { app } = setup()
    const res = await request(app)
      .put('/api/v1/drivers/me/licence')
      .send({ licenceNo: 'DWC-1', jeepPermitNo: 'YP-1' })
    expect(res.status).toBe(401)
  })

  it('rate limit: the 4th request in the window gets 429 RATE_LIMITED', async () => {
    const tight = { windowMinutes: 15, limit: 3 }
    const { app } = setup({ register: tight, requestCode: tight, verifyCode: tight })
    const statuses: number[] = []
    for (let i = 0; i < 4; i++) {
      const res = await request(app)
        .post('/api/v1/auth/driver/request-code')
        .send({ phone: '0770001111' })
      statuses.push(res.status)
      if (res.status === 429) expect(res.body.error.code).toBe('RATE_LIMITED')
    }
    expect(statuses).toEqual([202, 202, 202, 429])
  })
})

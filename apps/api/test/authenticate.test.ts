import express, { type Express } from 'express'
import { pino } from 'pino'
import { pinoHttp } from 'pino-http'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { requireApprovedDriver, requireAuth, requireRole } from '../src/middleware/authenticate.ts'
import { errorHandler } from '../src/middleware/errorHandler.ts'
import { createAccessTokens } from '../src/modules/auth/accessTokens.ts'
import type { LicenceStatus } from '@wildoralk/shared'

const tokens = createAccessTokens('test-secret-that-is-at-least-32-characters-long')
const ids = { visitor: 'v-1', admin: 'a-1', pending: 'd-pending', approved: 'd-approved' }
const licence: Record<string, LicenceStatus> = {
  [ids.pending]: 'pending',
  [ids.approved]: 'approved',
}

/** A tiny app with one route per guard, so each rule is tested on its own. */
function buildApp(): Express {
  const app = express()
  app.use(pinoHttp({ logger: pino({ level: 'silent' }) }))
  const auth = requireAuth(tokens)
  app.get('/any', auth, (_req, res) => {
    res.json({ ok: true })
  })
  app.get('/admin', auth, requireRole('admin'), (_req, res) => {
    res.json({ ok: true })
  })
  app.get(
    '/driver',
    auth,
    requireApprovedDriver(async (userId) => licence[userId] ?? null),
    (_req, res) => {
      res.json({ ok: true })
    },
  )
  app.use(errorHandler)
  return app
}

async function bearer(userId: string, role: 'driver' | 'visitor' | 'admin') {
  const { token } = await tokens.sign({ userId, role })
  return `Bearer ${token}`
}

describe('requireAuth', () => {
  const app = buildApp()

  it('rejects a request without a token (401)', async () => {
    const res = await request(app).get('/any')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })

  it('rejects a malformed Authorization header', async () => {
    const res = await request(app).get('/any').set('Authorization', 'Token abc')
    expect(res.status).toBe(401)
  })

  it('accepts a valid token', async () => {
    const res = await request(app)
      .get('/any')
      .set('Authorization', await bearer(ids.visitor, 'visitor'))
    expect(res.status).toBe(200)
  })
})

describe('requireRole', () => {
  const app = buildApp()

  it('lets an admin through', async () => {
    const res = await request(app)
      .get('/admin')
      .set('Authorization', await bearer(ids.admin, 'admin'))
    expect(res.status).toBe(200)
  })

  it('returns 403 for a non-admin on an admin route (US02 criterion 5)', async () => {
    const res = await request(app)
      .get('/admin')
      .set('Authorization', await bearer(ids.visitor, 'visitor'))
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })
})

describe('requireApprovedDriver', () => {
  const app = buildApp()

  it('returns 403 LICENCE_NOT_APPROVED for a pending driver (US01 criterion 2)', async () => {
    const res = await request(app)
      .get('/driver')
      .set('Authorization', await bearer(ids.pending, 'driver'))
    expect(res.status).toBe(403)
    expect(res.body.error).toMatchObject({
      code: 'LICENCE_NOT_APPROVED',
      message: 'Your licence is waiting for approval.',
    })
  })

  it('lets an approved driver through', async () => {
    const res = await request(app)
      .get('/driver')
      .set('Authorization', await bearer(ids.approved, 'driver'))
    expect(res.status).toBe(200)
  })

  it('returns 403 for a visitor on a driver route', async () => {
    const res = await request(app)
      .get('/driver')
      .set('Authorization', await bearer(ids.visitor, 'visitor'))
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })
})

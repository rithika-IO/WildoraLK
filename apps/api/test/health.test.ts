import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'

const silentLogger = pino({ level: 'silent' })

/** A fake database that returns fixed rows, so these tests need no real PostgreSQL. */
function fakeDb(rows: Record<string, unknown>[]): Queryable {
  return { query: async () => ({ rows }) } as Queryable
}

/** A fake database that always fails, like PostgreSQL being stopped. */
function brokenDb(): Queryable {
  return {
    query: async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:5433')
    },
  } as Queryable
}

function buildApp(db: Queryable) {
  return createApp({ db, logger: silentLogger, corsOrigins: ['http://localhost:5173'] })
}

describe('GET /health', () => {
  it('returns 200 and the PostGIS version when the database is up', async () => {
    const res = await request(buildApp(fakeDb([{ postgis: '3.6.4' }]))).get('/health')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'ok', database: 'up', postgis: '3.6.4' })
  })

  it('returns 503 without leaking the database error when the database is down', async () => {
    const res = await request(buildApp(brokenDb())).get('/health')

    expect(res.status).toBe(503)
    expect(res.body).toMatchObject({ status: 'degraded', database: 'down', postgis: null })
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED')
  })
})

describe('app defaults', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(buildApp(fakeDb([]))).get('/does-not-exist')

    expect(res.status).toBe(404)
    expect(res.body.error.message).toContain('/does-not-exist')
  })

  it('returns 400 with a safe message for invalid JSON bodies', async () => {
    const res = await request(buildApp(fakeDb([])))
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":')

    expect(res.status).toBe(400)
    expect(res.body.error.message).toBeTypeOf('string')
  })

  it('sets security headers and hides the Express signature', async () => {
    const res = await request(buildApp(fakeDb([]))).get('/health')

    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })
})

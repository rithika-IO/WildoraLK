import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'

const db = { query: async () => ({ rows: [] }) } as Queryable
const logger = pino({ level: 'silent' })

describe('API documentation', () => {
  const app = createApp({ db, logger, corsOrigins: [], enableDocs: true })

  it('serves an OpenAPI 3.1 document that describes /health', async () => {
    const res = await request(app).get('/openapi.json')

    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe('3.1.0')
    expect(res.body.paths['/health'].get.responses).toHaveProperty('200')
    expect(res.body.components.schemas).toHaveProperty('HealthReport')
    expect(res.body.components.schemas).toHaveProperty('ErrorResponse')
  })

  it('serves Swagger UI without the HTTPS upgrade that breaks it on localhost', async () => {
    const res = await request(app).get('/docs/')

    expect(res.status).toBe(200)
    expect(res.text).toContain('swagger-ui')
    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests')
  })

  it('keeps the strict policy on normal API routes', async () => {
    const res = await request(app).get('/health')
    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests')
  })

  it('does not expose docs when disabled (production)', async () => {
    const prodApp = createApp({ db, logger, corsOrigins: [] })
    expect((await request(prodApp).get('/openapi.json')).status).toBe(404)
    expect((await request(prodApp).get('/docs/')).status).toBe(404)
  })
})

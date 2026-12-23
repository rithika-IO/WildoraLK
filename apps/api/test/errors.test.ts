import express from 'express'
import { pino } from 'pino'
import { pinoHttp } from 'pino-http'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { AppError, conflict } from '../src/lib/errors.ts'
import { validate } from '../src/lib/validate.ts'
import { errorHandler } from '../src/middleware/errorHandler.ts'

function appThatThrows(error: unknown) {
  const app = express()
  app.use(pinoHttp({ logger: pino({ level: 'silent' }) }))
  app.get('/', () => {
    throw error
  })
  app.use(errorHandler)
  return app
}

describe('error handling', () => {
  it('turns an AppError into its status, code and message', async () => {
    const res = await request(appThatThrows(conflict('Session is full.'))).get('/')
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Session is full.' } })
  })

  it('hides the details of unexpected errors', async () => {
    const res = await request(appThatThrows(new Error('password=hunter2 in SQL'))).get('/')
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Internal server error' } })
  })

  it('validate() reports every invalid field', () => {
    const schema = z.object({ phone: z.string().min(10), people: z.number().int().positive() })
    try {
      validate(schema, { phone: '123', people: -1 })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      const appError = error as AppError
      expect(appError.status).toBe(400)
      expect(appError.code).toBe('VALIDATION_FAILED')
      expect(appError.fields?.map((f) => f.path)).toEqual(['phone', 'people'])
    }
  })
})

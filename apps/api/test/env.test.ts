import { describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env.ts'

const validEnv = {
  DATABASE_URL: 'postgres://wildora:secret@localhost:5433/wildora',
  JWT_SECRET: 'test-secret-that-is-at-least-32-characters-long',
}

describe('loadEnv', () => {
  it('applies defaults when only the required variable is set', () => {
    const env = loadEnv(validEnv)

    expect(env).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 4000,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: ['http://localhost:5173'],
    })
  })

  it('converts the port from text to a number and splits the CORS list', () => {
    const env = loadEnv({
      ...validEnv,
      API_PORT: '8080',
      CORS_ORIGINS: 'http://localhost:5173, https://wildoralk.com ,',
    })

    expect(env.API_PORT).toBe(8080)
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://wildoralk.com'])
  })

  it('fails with a message naming the variable when DATABASE_URL is missing', () => {
    expect(() => loadEnv({ JWT_SECRET: validEnv.JWT_SECRET })).toThrow(/DATABASE_URL/)
  })

  it('rejects a database URL that is not PostgreSQL', () => {
    expect(() => loadEnv({ DATABASE_URL: 'mysql://localhost/wildora' })).toThrow(
      /must be a postgres:\/\/ URL/,
    )
  })

  it('rejects a JWT secret that is too short to be safe', () => {
    expect(() => loadEnv({ ...validEnv, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/)
  })

  it('rejects an out-of-range port', () => {
    expect(() => loadEnv({ ...validEnv, API_PORT: '70000' })).toThrow(/API_PORT/)
  })
})

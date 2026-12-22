import { describe, expect, it } from 'vitest'
import {
  PASSWORD_MIN_LENGTH,
  passwordLoginRequestSchema,
  visitorRegisterRequestSchema,
} from '../src/index.ts'

describe('visitorRegisterRequestSchema', () => {
  const valid = {
    fullName: 'Ana Silva',
    email: '  Ana.Silva@Example.COM ',
    password: 'tea at the yala gate',
  }

  it('lowercases and trims the email, and keeps the password exactly as typed', () => {
    expect(
      visitorRegisterRequestSchema.parse({ ...valid, password: '  spaces count too  ' }),
    ).toEqual({
      fullName: 'Ana Silva',
      email: 'ana.silva@example.com',
      password: '  spaces count too  ',
    })
  })

  it(`needs at least ${PASSWORD_MIN_LENGTH} characters, with no other rules`, () => {
    expect(
      visitorRegisterRequestSchema.safeParse({ ...valid, password: 'a'.repeat(14) }).success,
    ).toBe(false)
    expect(
      visitorRegisterRequestSchema.safeParse({ ...valid, password: 'a'.repeat(15) }).success,
    ).toBe(true)
  })

  it('counts an emoji as one character, as NIST asks', () => {
    // 14 letters + 1 emoji = 15 characters (but 16 UTF-16 code units)
    const password = `${'a'.repeat(14)}\u{1F406}`
    expect(visitorRegisterRequestSchema.safeParse({ ...valid, password }).success).toBe(true)
  })

  it('rejects an invalid email', () => {
    expect(
      visitorRegisterRequestSchema.safeParse({ ...valid, email: 'not-an-email' }).success,
    ).toBe(false)
  })
})

describe('passwordLoginRequestSchema', () => {
  it('does not apply the length rule, so older short passwords can still sign in', () => {
    expect(
      passwordLoginRequestSchema.safeParse({ email: 'a@b.lk', password: 'short' }).success,
    ).toBe(true)
  })
})

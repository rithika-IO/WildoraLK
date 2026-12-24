import { describe, expect, it } from 'vitest'
import {
  deriveKey,
  generateNumericCode,
  hmacSha256,
  safeEqualHex,
} from '../src/lib/secureRandom.ts'

describe('secure random helpers', () => {
  it('makes 6-digit codes, keeping leading zeros', () => {
    for (let i = 0; i < 200; i++) expect(generateNumericCode()).toMatch(/^\d{6}$/)
  })

  it('derives different keys for different purposes from one secret', () => {
    const secret = 'x'.repeat(32)
    expect(deriveKey(secret, 'login-codes').equals(deriveKey(secret, 'login-codes'))).toBe(true)
    expect(deriveKey(secret, 'login-codes').equals(deriveKey(secret, 'other'))).toBe(false)
  })

  it('compares hashes safely', () => {
    const key = deriveKey('x'.repeat(32), 'test')
    const a = hmacSha256(key, '123456')
    expect(safeEqualHex(a, hmacSha256(key, '123456'))).toBe(true)
    expect(safeEqualHex(a, hmacSha256(key, '123457'))).toBe(false)
    expect(safeEqualHex(a, 'abcd')).toBe(false) // different length must not throw
  })
})

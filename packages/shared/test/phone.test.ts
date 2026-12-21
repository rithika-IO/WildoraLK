import { describe, expect, it } from 'vitest'
import { formatSriLankanMobile, normaliseSriLankanMobile } from '../src/index.ts'

describe('normaliseSriLankanMobile', () => {
  it.each([
    ['0771234567', '+94771234567'],
    ['077 123 4567', '+94771234567'],
    ['077-123-4567', '+94771234567'],
    ['+94 77 123 4567', '+94771234567'],
    ['+94771234567', '+94771234567'],
    ['94771234567', '+94771234567'],
    ['771234567', '+94771234567'],
    ['  070 000 0001 ', '+94700000001'],
  ])('%s -> %s', (input, expected) => {
    expect(normaliseSriLankanMobile(input)).toBe(expected)
  })

  it.each([
    ['011 234 5678', 'a Colombo landline, not a mobile'],
    ['07712345', 'too short'],
    ['077123456789', 'too long'],
    ['+44 7700 900123', 'a UK number'],
    ['', 'empty'],
    ['abc', 'no digits'],
  ])('rejects %s (%s)', (input) => {
    expect(normaliseSriLankanMobile(input)).toBeNull()
  })

  it('formats a stored number for display', () => {
    expect(formatSriLankanMobile('+94771234567')).toBe('077 123 4567')
  })
})

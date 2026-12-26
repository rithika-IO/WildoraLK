import { describe, expect, it } from 'vitest'
import { expiryWarning, initials, longDate } from '../src/lib/profileText.ts'

describe('driver profile (D-04)', () => {
  it('initials: first and last name, ignoring notes in brackets', () => {
    expect(initials('Nimal Perera')).toBe('NP')
    expect(initials('  nimal  kumara perera (demo) ')).toBe('NP')
    expect(initials('Nimal')).toBe('N')
    expect(initials('නිමල් පෙරේරා')).toHaveLength(2)
    expect(initials('')).toBe('')
  })

  it('warns from 30 days before the licence expires', () => {
    const today = '2026-12-26'
    expect(expiryWarning('2027-01-26', today)).toBeNull() // 31 days
    expect(expiryWarning('2027-01-25', today)).toContain('in 30 days')
    expect(expiryWarning('2026-12-27', today)).toContain('in 1 day.')
    expect(expiryWarning('2026-12-26', today)).toContain('today')
    expect(expiryWarning('2026-12-25', today)).toContain('has expired')
  })

  it('writes dates in full', () => {
    expect(longDate('2027-06-30')).toBe('30 Jun 2027')
  })
})

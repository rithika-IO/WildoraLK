import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../src/lib/password.ts'

describe('password hashing', () => {
  it('produces an Argon2id hash with the OWASP settings', async () => {
    const passwordHash = await hashPassword('correct horse battery staple')
    expect(passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
  })

  it('verifies the right password and rejects a wrong one', async () => {
    const passwordHash = await hashPassword('correct horse battery staple')
    await expect(verifyPassword(passwordHash, 'correct horse battery staple')).resolves.toBe(true)
    await expect(verifyPassword(passwordHash, 'wrong password')).resolves.toBe(false)
  })

  it('salts each hash, so the same password never gives the same hash twice', async () => {
    const [first, second] = await Promise.all([hashPassword('same'), hashPassword('same')])
    expect(first).not.toBe(second)
  })
})

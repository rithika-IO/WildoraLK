import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../src/lib/password.ts'

describe('Argon2id password hashing (real, slow on purpose)', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('tea at the yala gate')
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/) // the OWASP settings
    await expect(verifyPassword(hash, 'tea at the yala gate')).resolves.toBe(true)
    await expect(verifyPassword(hash, 'tea at the yala gatE')).resolves.toBe(false)
  })

  it('gives a different hash each time (random salt), so equal passwords look different', async () => {
    expect(await hashPassword('same password here')).not.toBe(
      await hashPassword('same password here'),
    )
  })
})

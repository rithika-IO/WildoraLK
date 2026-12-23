import { describe, expect, it } from 'vitest'
import { ACCESS_TOKEN_TTL_SECONDS, createAccessTokens } from '../src/modules/auth/accessTokens.ts'

const SECRET = 'test-secret-that-is-at-least-32-characters-long'
const tokens = createAccessTokens(SECRET)
const user = { userId: '00000000-0000-4000-8000-000000000005', role: 'visitor' as const }

describe('access tokens', () => {
  it('round-trips the user id and role', async () => {
    const { token } = await tokens.sign(user)
    await expect(tokens.verify(token)).resolves.toEqual(user)
  })

  it('expires after 15 minutes', async () => {
    const issued = new Date('2026-01-01T00:00:00Z')
    const { expiresAt } = await tokens.sign(user, issued)
    expect(expiresAt.getTime() - issued.getTime()).toBe(ACCESS_TOKEN_TTL_SECONDS * 1000)

    const old = await tokens.sign(user, new Date(Date.now() - 16 * 60 * 1000))
    await expect(tokens.verify(old.token)).resolves.toBeNull()
  })

  it('rejects a token signed with a different secret', async () => {
    const other = createAccessTokens('another-secret-that-is-also-32-characters')
    const { token } = await other.sign(user)
    await expect(tokens.verify(token)).resolves.toBeNull()
  })

  it('rejects a token whose role was edited (signature no longer matches)', async () => {
    const { token } = await tokens.sign(user)
    const [header, payload, signature] = token.split('.') as [string, string, string]
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())
    claims.role = 'admin'
    const forged = `${header}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.${signature}`
    await expect(tokens.verify(forged)).resolves.toBeNull()
  })

  it('rejects an unsigned "alg: none" token', async () => {
    // A classic JWT attack: no signature, claiming to be an admin. Pinning HS256 blocks it.
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
    const body = Buffer.from(JSON.stringify({ sub: user.userId, role: 'admin' })).toString(
      'base64url',
    )
    await expect(tokens.verify(`${header}.${body}.`)).resolves.toBeNull()
  })

  it('rejects garbage', async () => {
    await expect(tokens.verify('not-a-jwt')).resolves.toBeNull()
  })
})

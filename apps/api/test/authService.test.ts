import { describe, expect, it } from 'vitest'
import { sha256 } from '../src/lib/secureRandom.ts'
import { driver, fakes, NOW, visitor } from './fakes/auth.ts'

describe('auth service', () => {
  it('issueSession stores only the hash of the refresh token, valid for 30 days', async () => {
    const { service, rows } = fakes()
    const issued = await service.issueSession(visitor)

    expect(rows).toHaveLength(1)
    expect(rows[0]?.tokenHash).toBe(sha256(issued.refreshToken))
    expect(rows[0]?.tokenHash).not.toContain(issued.refreshToken)
    expect(rows[0]!.expiresAt.getTime() - NOW.getTime()).toBe(30 * 24 * 60 * 60 * 1000)
    expect(issued.session.user).toEqual(visitor)
  })

  it('refresh returns a new pair and revokes the old token', async () => {
    const { service, rows } = fakes()
    const first = await service.issueSession(visitor)
    const second = await service.refresh(first.refreshToken)

    expect(second.refreshToken).not.toBe(first.refreshToken)
    expect(rows[0]?.revokedAt).toEqual(NOW)
    expect(rows[0]?.replacedBy).toBe(rows[1]?.tokenId)
  })

  it('reusing a revoked token revokes every token of that user', async () => {
    const { service, rows } = fakes()
    const first = await service.issueSession(visitor)
    await service.refresh(first.refreshToken)

    await expect(service.refresh(first.refreshToken)).rejects.toMatchObject({ status: 401 })
    expect(rows.every((r) => r.revokedAt)).toBe(true)
  })

  it('rejects an expired token', async () => {
    const { service, rows } = fakes()
    const issued = await service.issueSession(visitor)
    rows[0]!.expiresAt = new Date(NOW.getTime() - 1)
    await expect(service.refresh(issued.refreshToken)).rejects.toMatchObject({ status: 401 })
  })

  it('rejects an unknown token', async () => {
    const { service } = fakes()
    await expect(service.refresh('never-issued')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    })
  })

  it('rejects when another request rotated the same token first (race)', async () => {
    const { service } = fakes({ loseRace: true })
    const issued = await service.issueSession(visitor)
    await expect(service.refresh(issued.refreshToken)).rejects.toMatchObject({ status: 401 })
  })

  it('logout revokes the token, and ignores a missing token', async () => {
    const { service, rows } = fakes()
    const issued = await service.issueSession(visitor)
    await service.logout(undefined)
    expect(rows[0]?.revokedAt).toBeNull()
    await service.logout(issued.refreshToken)
    expect(rows[0]?.revokedAt).toEqual(NOW)
  })

  it('me includes the licence status for drivers only', async () => {
    const { service } = fakes()
    await expect(service.me(driver.userId)).resolves.toMatchObject({
      driver: { licenceStatus: 'pending' },
    })
    await expect(service.me(visitor.userId)).resolves.toMatchObject({ driver: null })
    await expect(service.me('missing')).rejects.toMatchObject({ status: 404 })
  })
})

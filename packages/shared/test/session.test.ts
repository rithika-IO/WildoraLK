import { describe, expect, it } from 'vitest'
import { createAuthSession, type RefreshTokenStore } from '../src/index.ts'

const user = {
  userId: '00000000-0000-4000-8000-000000000005',
  role: 'visitor',
  fullName: 'Visitor',
  email: 'visitor@wildoralk.test',
  phone: null,
}
const session = (n: number) => ({
  accessToken: `access-${n}`,
  accessTokenExpiresAt: '2026-12-22T10:15:00.000Z',
  refreshToken: `refresh-${n}-${'x'.repeat(30)}`,
  user,
})

/**
 * A fake API: /auth/refresh hands out numbered sessions, /me accepts only the newest access
 * token. Every request is recorded so tests can count refreshes.
 */
function fakeApi() {
  const calls: { url: string; auth: string | null }[] = []
  let issued = 0
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const auth = new Headers(init?.headers).get('Authorization')
    calls.push({ url, auth })
    if (url.endsWith('/auth/refresh')) {
      issued += 1
      return Response.json(session(issued))
    }
    if (url.endsWith('/me')) {
      if (auth !== `Bearer access-${issued}`) {
        return Response.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Please sign in again.' } },
          { status: 401 },
        )
      }
      return Response.json({ user, driver: null })
    }
    return new Response(null, { status: 204 })
  }) as typeof fetch
  const refreshes = () => calls.filter((c) => c.url.endsWith('/auth/refresh')).length
  return { fetchImpl, calls, refreshes }
}

function memoryStore(initial: string | null): RefreshTokenStore & { value: string | null } {
  return {
    value: initial,
    async load() {
      return this.value
    },
    async save(token) {
      this.value = token
    },
    async clear() {
      this.value = null
    },
  }
}

describe('createAuthSession', () => {
  it('refreshes once, then retries the call, when there is no access token yet', async () => {
    const fake = fakeApi()
    const auth = createAuthSession('http://api', { fetchImpl: fake.fetchImpl })
    await expect(auth.withAuth(() => auth.api.me())).resolves.toMatchObject({ user })
    expect(fake.refreshes()).toBe(1)
  })

  it('runs ONE refresh when several calls need it at the same moment (single flight)', async () => {
    const fake = fakeApi()
    const auth = createAuthSession('http://api', { fetchImpl: fake.fetchImpl })
    await Promise.all([1, 2, 3].map(() => auth.withAuth(() => auth.api.me())))
    expect(fake.refreshes()).toBe(1)
  })

  it('mobile: sends the stored refresh token and stores the new one', async () => {
    const fake = fakeApi()
    const store = memoryStore('stored-token-'.padEnd(40, 'y'))
    const auth = createAuthSession('http://api', { fetchImpl: fake.fetchImpl, store })
    await auth.refresh()
    expect(store.value).toBe(session(1).refreshToken)
  })

  it('mobile: with nothing stored, does not call the API at all', async () => {
    const fake = fakeApi()
    const auth = createAuthSession('http://api', {
      fetchImpl: fake.fetchImpl,
      store: memoryStore(null),
    })
    await expect(auth.refresh()).resolves.toBe(false)
    expect(fake.calls).toHaveLength(0)
  })

  it('a 401 from refresh means "signed out": the stored token is cleared', async () => {
    const store = memoryStore('revoked-token-'.padEnd(40, 'z'))
    const fetchImpl = (async () =>
      Response.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Please sign in again.' } },
        { status: 401 },
      )) as typeof fetch
    const auth = createAuthSession('http://api', { fetchImpl, store })
    await expect(auth.refresh()).resolves.toBe(false)
    expect(store.value).toBeNull()
  })

  it('no connection: the error is passed on and the stored token is KEPT', async () => {
    const store = memoryStore('kept-token-'.padEnd(40, 'k'))
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed')
    }) as typeof fetch
    const auth = createAuthSession('http://api', { fetchImpl, store })
    await expect(auth.refresh()).rejects.toBeInstanceOf(TypeError)
    expect(store.value).not.toBeNull()
  })

  it('logout clears the local session even when the API cannot be reached', async () => {
    const store = memoryStore('some-token-'.padEnd(40, 's'))
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed')
    }) as typeof fetch
    const auth = createAuthSession('http://api', { fetchImpl, store })
    await auth.logout()
    expect(store.value).toBeNull()
  })
})

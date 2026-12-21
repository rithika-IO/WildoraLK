import { describe, expect, it } from 'vitest'
import { ApiError, createApiClient } from '../src/index.ts'

/** A fake fetch that always answers with the given status and JSON body. */
function fakeFetch(status: number, body: unknown) {
  const calls: string[] = []
  const fetchImpl = (async (input: RequestInfo | URL) => {
    calls.push(String(input))
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  return { fetchImpl, calls }
}

const healthy = { status: 'ok', database: 'up', postgis: '3.6.4', uptimeSeconds: 12 }

describe('createApiClient', () => {
  it('joins the base URL and path without a double slash', async () => {
    const { fetchImpl, calls } = fakeFetch(200, healthy)
    await createApiClient('http://localhost:4000/', fetchImpl).getHealth()
    expect(calls).toEqual(['http://localhost:4000/health'])
  })

  it('returns the parsed health report', async () => {
    const { fetchImpl } = fakeFetch(200, healthy)
    await expect(createApiClient('http://api', fetchImpl).getHealth()).resolves.toEqual(healthy)
  })

  it('treats 503 from /health as a normal "degraded" report, not an error', async () => {
    const degraded = { status: 'degraded', database: 'down', postgis: null, uptimeSeconds: 3 }
    const { fetchImpl } = fakeFetch(503, degraded)
    await expect(createApiClient('http://api', fetchImpl).getHealth()).resolves.toEqual(degraded)
  })

  it('throws ApiError with the API message and code for other error statuses', async () => {
    const { fetchImpl } = fakeFetch(500, {
      error: { code: 'INTERNAL', message: 'Internal server error' },
    })
    const promise = createApiClient('http://api', fetchImpl).getHealth()
    await expect(promise).rejects.toBeInstanceOf(ApiError)
    await expect(promise).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL',
      message: 'Internal server error',
    })
  })

  it('still throws a useful ApiError when the error body is not in our format', async () => {
    const { fetchImpl } = fakeFetch(502, '<html>Bad gateway</html>')
    await expect(createApiClient('http://api', fetchImpl).getHealth()).rejects.toMatchObject({
      status: 502,
      code: undefined,
      message: 'Request failed with status 502',
    })
  })

  it('rejects a response that does not match the contract', async () => {
    const { fetchImpl } = fakeFetch(200, { status: 'great' })
    await expect(createApiClient('http://api', fetchImpl).getHealth()).rejects.toThrow()
  })

  it('sends the access token only on calls that need it', async () => {
    const seen: Record<string, string | null> = {}
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      seen[String(input)] = headers.get('Authorization')
      const body = String(input).endsWith('/me')
        ? {
            user: {
              userId: '00000000-0000-4000-8000-000000000002',
              role: 'driver',
              fullName: 'Nimal',
              email: null,
              phone: '+94770000002',
            },
            driver: null,
          }
        : healthy
      return new Response(JSON.stringify(body), { status: 200 })
    }) as typeof fetch
    const api = createApiClient('http://api', { fetchImpl, getAccessToken: () => 'abc' })
    await api.getHealth()
    await api.me()
    expect(seen['http://api/health']).toBeNull()
    expect(seen['http://api/api/v1/me']).toBe('Bearer abc')
  })

  it('posts JSON bodies and handles 204 No Content from logout', async () => {
    let sent: { method?: string; body?: unknown; type?: string | null } = {}
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      sent = {
        method: init?.method,
        body: JSON.parse(String(init?.body)),
        type: new Headers(init?.headers).get('Content-Type'),
      }
      return new Response(null, { status: 204 })
    }) as typeof fetch
    await expect(
      createApiClient('http://api', { fetchImpl }).logout('t'.repeat(43)),
    ).resolves.toBeUndefined()
    expect(sent).toEqual({
      method: 'POST',
      body: { refreshToken: 't'.repeat(43) },
      type: 'application/json',
    })
  })

  it('exposes the error code, e.g. LICENCE_TAKEN, for the form to act on', async () => {
    const { fetchImpl } = fakeFetch(409, {
      error: { code: 'LICENCE_TAKEN', message: 'This licence is already registered.' },
    })
    await expect(
      createApiClient('http://api', fetchImpl).registerDriver({
        fullName: 'A B',
        phone: '0771234567',
        licenceNo: 'DL1234',
        jeepPermitNo: 'JP1234',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'LICENCE_TAKEN' })
  })
})

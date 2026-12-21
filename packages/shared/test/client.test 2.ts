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

  it('throws ApiError with the API message for other error statuses', async () => {
    const { fetchImpl } = fakeFetch(500, { error: { message: 'Internal server error' } })
    const promise = createApiClient('http://api', fetchImpl).getHealth()
    await expect(promise).rejects.toBeInstanceOf(ApiError)
    await expect(promise).rejects.toMatchObject({ status: 500, message: 'Internal server error' })
  })

  it('rejects a response that does not match the contract', async () => {
    const { fetchImpl } = fakeFetch(200, { status: 'great' })
    await expect(createApiClient('http://api', fetchImpl).getHealth()).rejects.toThrow()
  })
})

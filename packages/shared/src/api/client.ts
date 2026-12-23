import type { z } from 'zod'
import type { ErrorCode } from '../errors.ts'
import { errorResponseSchema } from '../schemas/common.ts'
import { healthReportSchema, type HealthReport } from '../schemas/health.ts'

/** Removes trailing slashes with a simple loop (a regex like /\/+$/ can be slow on bad input). */
function trimTrailingSlashes(url: string): string {
  let end = url.length
  while (end > 0 && url[end - 1] === '/') end--
  return url.slice(0, end)
}

/**
 * Thrown when the API answers with an error status. Apps branch on `code`
 * (e.g. 'LICENCE_NOT_APPROVED'), not on the message text.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode | undefined

  constructor(status: number, message: string, code?: ErrorCode) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface RequestOptions extends RequestInit {
  /** Statuses whose body is a normal response rather than an error (default: 2xx only). */
  acceptStatuses?: number[]
}

/**
 * One typed client for the WildoraLK API, used by the driver, visitor and admin apps.
 * Every response is checked against its Zod schema, so if the API and an app ever disagree
 * about a response's shape, the app gets a clear error instead of silently wrong data.
 *
 * `fetchImpl` can be replaced in tests with a fake.
 */
export function createApiClient(baseUrl: string, fetchImpl: typeof fetch = fetch) {
  const root = trimTrailingSlashes(baseUrl)

  async function request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}) {
    const { acceptStatuses, ...init } = options
    const response = await fetchImpl(`${root}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    })
    const body: unknown = await response.json().catch(() => null)

    const accepted = acceptStatuses?.includes(response.status) ?? response.ok
    if (!accepted) {
      const parsedError = errorResponseSchema.safeParse(body)
      if (parsedError.success) {
        const { message, code } = parsedError.data.error
        throw new ApiError(response.status, message, code)
      }
      throw new ApiError(response.status, `Request failed with status ${response.status}`)
    }
    return schema.parse(body)
  }

  return {
    /** 200 when healthy, 503 when the database is down; both carry a HealthReport. */
    getHealth(): Promise<HealthReport> {
      return request('/health', healthReportSchema, { acceptStatuses: [200, 503] })
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

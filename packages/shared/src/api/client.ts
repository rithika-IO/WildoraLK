import { z } from 'zod'
import type { ErrorCode } from '../errors.ts'
import {
  authSessionSchema,
  meResponseSchema,
  type AuthSession,
  type MeResponse,
} from '../schemas/auth.ts'
import { errorResponseSchema } from '../schemas/common.ts'
import {
  codeSentResponseSchema,
  type CodeSentResponse,
  type DriverRegisterRequest,
  type LicenceResubmitRequest,
} from '../schemas/driverAuth.ts'
import { healthReportSchema, type HealthReport } from '../schemas/health.ts'
import {
  jeepSchema,
  licenceDetailSchema,
  licenceQueuePageSchema,
  operatorOptionSchema,
  type Jeep,
  type LicenceDecision,
  type LicenceDetail,
  type LicenceQueuePage,
  type LicenceQueueQuery,
  type OperatorOption,
  type RegisterJeepRequest,
} from '../schemas/licenceAdmin.ts'
import {
  driverRecordSchema,
  driverRecordsPageSchema,
  operatorRecordSchema,
  operatorRecordsPageSchema,
  vehicleRecordSchema,
  vehicleRecordsPageSchema,
  type CreateOperatorRequest,
  type DriverRecord,
  type OperatorRecord,
  type RecordsPage,
  type RecordsQuery,
  type UpdateDriverRequest,
  type UpdateOperatorRequest,
  type UpdateVehicleRequest,
  type VehicleRecord,
} from '../schemas/records.ts'
import {
  parkPackSchema,
  parkPackVersionSchema,
  type ParkPack,
  type ParkPackVersion,
} from '../schemas/parkPack.ts'
import { parkRulesSchema, type ParkRules, type UpdateRulesRequest } from '../schemas/rules.ts'
import {
  bookingSchema,
  sessionsResponseSchema,
  type Booking,
  type SessionsResponse,
} from '../schemas/sessions.ts'
import type { PasswordLoginRequest, VisitorRegisterRequest } from '../schemas/passwordAuth.ts'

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
  /** For VALIDATION_FAILED: which fields were wrong, so a form can highlight them. */
  readonly fields: { path: string; message: string }[]

  constructor(
    status: number,
    message: string,
    code?: ErrorCode,
    fields: { path: string; message: string }[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  /** Statuses whose body is a normal response rather than an error (default: 2xx only). */
  acceptStatuses?: number[]
  /** Sent as JSON. */
  json?: unknown
  /** Attach the access token (Authorization: Bearer ...). */
  auth?: boolean
}

export interface ApiClientOptions {
  /** Replaced in tests with a fake. */
  fetchImpl?: typeof fetch
  /** Returns the current access token, or null when signed out. Apps keep it in memory. */
  getAccessToken?: () => string | null
  /**
   * 'include' makes the browser send and store the refresh-token cookie on cross-origin calls
   * (web apps). Leave it out in the driver app: React Native has no cookie jar we rely on.
   */
  credentials?: 'include' | 'same-origin' | 'omit'
}

/**
 * One typed client for the WildoraLK API, used by the driver, visitor and admin apps.
 * Every response is checked against its Zod schema, so if the API and an app ever disagree
 * about a response's shape, the app gets a clear error instead of silently wrong data.
 *
 * The second argument may be a fetch function (older call style) or an options object.
 */
export function createApiClient(
  baseUrl: string,
  fetchOrOptions: typeof fetch | ApiClientOptions = {},
) {
  const options: ApiClientOptions =
    typeof fetchOrOptions === 'function' ? { fetchImpl: fetchOrOptions } : fetchOrOptions
  const fetchImpl = options.fetchImpl ?? fetch
  const root = trimTrailingSlashes(baseUrl)

  async function send(path: string, options_: RequestOptions): Promise<Response> {
    const { acceptStatuses, json, auth, ...init } = options_
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (json !== undefined) headers['Content-Type'] = 'application/json'
    if (auth) {
      const token = options.getAccessToken?.()
      if (token) headers.Authorization = `Bearer ${token}`
    }
    const response = await fetchImpl(`${root}${path}`, {
      ...init,
      ...(options.credentials && { credentials: options.credentials }),
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      ...(json !== undefined && { body: JSON.stringify(json) }),
    })
    const accepted = acceptStatuses?.includes(response.status) ?? response.ok
    if (!accepted) {
      const body: unknown = await response.json().catch(() => null)
      const parsedError = errorResponseSchema.safeParse(body)
      if (parsedError.success) {
        const { message, code, fields } = parsedError.data.error
        throw new ApiError(response.status, message, code, fields)
      }
      throw new ApiError(response.status, `Request failed with status ${response.status}`)
    }
    return response
  }

  async function request<T>(path: string, schema: z.ZodType<T>, options_: RequestOptions = {}) {
    const response = await send(path, options_)
    const body: unknown = await response.json().catch(() => null)
    return schema.parse(body)
  }

  /** The three admin record types work the same way: search, open, save. */
  function records<Item, Edit>(
    path: string,
    item: z.ZodType<Item>,
    page: z.ZodType<RecordsPage<Item>>,
  ) {
    const base = `/api/v1/admin/${path}`
    return {
      list(query: Partial<RecordsQuery> = {}): Promise<RecordsPage<Item>> {
        const params = new URLSearchParams()
        for (const [key, value] of Object.entries(query)) params.set(key, String(value))
        return request(`${base}?${params}`, page, { auth: true })
      },
      get(id: string): Promise<Item> {
        return request(`${base}/${encodeURIComponent(id)}`, item, { auth: true })
      },
      /** 409 CONFLICT if somebody else saved since `version` was loaded. */
      update(id: string, body: Edit): Promise<Item> {
        return request(`${base}/${encodeURIComponent(id)}`, item, {
          method: 'PUT',
          json: body,
          auth: true,
        })
      },
    }
  }

  return {
    /** 200 when healthy, 503 when the database is down; both carry a HealthReport. */
    getHealth(): Promise<HealthReport> {
      return request('/health', healthReportSchema, { acceptStatuses: [200, 503] })
    },

    // ---- Driver sign-up and sign-in (US01) ----

    /** Creates a pending driver account and texts a sign-in code. 409 LICENCE_TAKEN/PHONE_TAKEN. */
    registerDriver(body: DriverRegisterRequest): Promise<CodeSentResponse> {
      return request('/api/v1/auth/driver/register', codeSentResponseSchema, {
        method: 'POST',
        json: body,
      })
    },

    /** Texts a sign-in code if the number has a driver account (the answer never says). */
    requestDriverCode(phone: string): Promise<CodeSentResponse> {
      return request('/api/v1/auth/driver/request-code', codeSentResponseSchema, {
        method: 'POST',
        json: { phone },
      })
    },

    /** Exchanges the code for a session. The refresh token comes back in the body. */
    verifyDriverCode(phone: string, code: string): Promise<AuthSession> {
      return request('/api/v1/auth/driver/verify-code', authSessionSchema, {
        method: 'POST',
        json: { phone, code },
      })
    },

    // ---- Visitor and admin sign-in (M1 task) ----
    // Web apps: the refresh token comes back as an httpOnly cookie, never in the body.

    /** Creates a visitor account and signs in. 409 EMAIL_TAKEN. */
    registerVisitor(body: VisitorRegisterRequest): Promise<AuthSession> {
      return request('/api/v1/auth/visitor/register', authSessionSchema, {
        method: 'POST',
        json: body,
      })
    },

    /** 401 INVALID_CREDENTIALS for a wrong email OR a wrong password (same answer). */
    loginVisitor(body: PasswordLoginRequest): Promise<AuthSession> {
      return request('/api/v1/auth/visitor/login', authSessionSchema, {
        method: 'POST',
        json: body,
      })
    },

    loginAdmin(body: PasswordLoginRequest): Promise<AuthSession> {
      return request('/api/v1/auth/admin/login', authSessionSchema, {
        method: 'POST',
        json: body,
      })
    },

    // ---- Sessions (all users) ----

    /** Mobile passes the token; web passes nothing and the cookie is used. */
    refresh(refreshToken?: string): Promise<AuthSession> {
      return request('/api/v1/auth/refresh', authSessionSchema, {
        method: 'POST',
        json: refreshToken ? { refreshToken } : {},
      })
    },

    async logout(refreshToken?: string): Promise<void> {
      await send('/api/v1/auth/logout', {
        method: 'POST',
        json: refreshToken ? { refreshToken } : {},
      })
    },

    me(): Promise<MeResponse> {
      return request('/api/v1/me', meResponseSchema, { auth: true })
    },

    /** Fix licence details while pending, or resubmit after a rejection (sets status pending). */
    resubmitLicence(body: LicenceResubmitRequest): Promise<MeResponse> {
      return request('/api/v1/drivers/me/licence', meResponseSchema, {
        method: 'PUT',
        json: body,
        auth: true,
      })
    },

    // ---- Driver: park sessions and bookings (US03) ----

    getSessions(date: string): Promise<SessionsResponse> {
      return request(`/api/v1/sessions?${new URLSearchParams({ date })}`, sessionsResponseSchema, {
        auth: true,
      })
    },

    /** 409 SESSION_FULL, SESSION_CLOSED or ALREADY_BOOKED. */
    bookSession(sessionId: string): Promise<Booking> {
      return request(`/api/v1/sessions/${encodeURIComponent(sessionId)}/bookings`, bookingSchema, {
        method: 'POST',
        auth: true,
      })
    },

    /** Bookings for sessions that have not started yet, soonest first. */
    getMyBookings(): Promise<Booking[]> {
      return request('/api/v1/drivers/me/bookings', z.array(bookingSchema), { auth: true })
    },

    async cancelBooking(bookingId: string): Promise<void> {
      await send(`/api/v1/drivers/me/bookings/${encodeURIComponent(bookingId)}`, {
        method: 'DELETE',
        auth: true,
      })
    },

    // ---- Driver: park pack for dead spots (US08) ----

    getParkPackVersion(): Promise<ParkPackVersion> {
      return request('/api/v1/park-pack/version', parkPackVersionSchema, { auth: true })
    },

    /** Throws a ZodError for a pack of another park or format. 409 without a booked session. */
    getParkPack(): Promise<ParkPack> {
      return request('/api/v1/park-pack', parkPackSchema, { auth: true })
    },

    // ---- Admin: licences and jeeps (US02) ----

    getLicenceQueue(query: Partial<LicenceQueueQuery> = {}): Promise<LicenceQueuePage> {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(query)) params.set(key, String(value))
      return request(`/api/v1/admin/licence-requests?${params}`, licenceQueuePageSchema, {
        auth: true,
      })
    },

    getLicenceDetail(driverId: string): Promise<LicenceDetail> {
      return request(
        `/api/v1/admin/licence-requests/${encodeURIComponent(driverId)}`,
        licenceDetailSchema,
        { auth: true },
      )
    },

    /** 409 CONFLICT if someone else decided first or the driver changed their details. */
    decideLicence(driverId: string, body: LicenceDecision): Promise<LicenceDetail> {
      return request(
        `/api/v1/admin/licence-requests/${encodeURIComponent(driverId)}`,
        licenceDetailSchema,
        { method: 'PATCH', json: body, auth: true },
      )
    },

    getRules(): Promise<ParkRules> {
      return request('/api/v1/admin/rules', parkRulesSchema, { auth: true })
    },

    /** 409 CONFLICT if another admin saved since `version` was loaded. */
    updateRules(body: UpdateRulesRequest): Promise<ParkRules> {
      return request('/api/v1/admin/rules', parkRulesSchema, {
        method: 'PUT',
        json: body,
        auth: true,
      })
    },

    // ---- Admin: driver, jeep and operator records (US02) ----

    driverRecords: records<DriverRecord, UpdateDriverRequest>(
      'drivers',
      driverRecordSchema,
      driverRecordsPageSchema,
    ),
    vehicleRecords: records<VehicleRecord, UpdateVehicleRequest>(
      'vehicles',
      vehicleRecordSchema,
      vehicleRecordsPageSchema,
    ),
    operatorRecords: records<OperatorRecord, UpdateOperatorRequest>(
      'operators',
      operatorRecordSchema,
      operatorRecordsPageSchema,
    ),

    createOperator(body: CreateOperatorRequest): Promise<OperatorRecord> {
      return request('/api/v1/admin/operators', operatorRecordSchema, {
        method: 'POST',
        json: body,
        auth: true,
      })
    },

    /** For dropdowns: operators a jeep can join (not the suspended ones). */
    getOperatorOptions(): Promise<OperatorOption[]> {
      return request('/api/v1/admin/operator-options', z.array(operatorOptionSchema), {
        auth: true,
      })
    },

    registerJeep(body: RegisterJeepRequest): Promise<Jeep> {
      return request('/api/v1/admin/vehicles', jeepSchema, {
        method: 'POST',
        json: body,
        auth: true,
      })
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

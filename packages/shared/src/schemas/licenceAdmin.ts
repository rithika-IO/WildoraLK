import { z } from 'zod'
import { LICENCE_STATUSES, OPERATOR_STATUSES } from '../statuses.ts'
import { documentNumber } from './driverAuth.ts'

// US02: the admin licence queue (A-02), licence detail and decisions (A-03).

const licenceStatusSchema = z.enum(LICENCE_STATUSES)

/** GET /api/v1/admin/licence-requests?status=pending&search=nuwan&page=1&limit=20 */
export const licenceQueueQuerySchema = z.object({
  status: licenceStatusSchema.default('pending'),
  search: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export type LicenceQueueQuery = z.infer<typeof licenceQueueQuerySchema>

export const licenceQueueItemSchema = z.object({
  driverId: z.uuid(),
  fullName: z.string(),
  phone: z.string().nullable(),
  licenceNo: z.string(),
  jeepPermitNo: z.string().nullable(),
  licenceStatus: licenceStatusSchema,
  submittedAt: z.iso.datetime(),
})

export type LicenceQueueItem = z.infer<typeof licenceQueueItemSchema>

export const licenceQueuePageSchema = z
  .object({
    items: z.array(licenceQueueItemSchema),
    page: z.number().int(),
    limit: z.number().int(),
    /** Matches for this status and search, over all pages. */
    total: z.number().int(),
    /** Drivers per status, for the tab labels. */
    counts: z.record(licenceStatusSchema, z.number().int()),
  })
  .meta({ id: 'LicenceQueuePage' })

export type LicenceQueuePage = z.infer<typeof licenceQueuePageSchema>

export const operatorOptionSchema = z
  .object({ operatorId: z.uuid(), name: z.string(), status: z.enum(OPERATOR_STATUSES) })
  .meta({ id: 'OperatorOption' })

export type OperatorOption = z.infer<typeof operatorOptionSchema>

export const jeepSchema = z
  .object({
    vehicleId: z.uuid(),
    regNo: z.string(),
    permitNo: z.string(),
    seats: z.number().int(),
    /** null = the jeep belongs to an independent driver. */
    operator: operatorOptionSchema.nullable(),
    /** A retired jeep cannot be given to a driver. */
    retired: z.boolean(),
  })
  .meta({ id: 'Jeep' })

export type Jeep = z.infer<typeof jeepSchema>

export const licenceHistoryEntrySchema = z.object({
  action: z.string().meta({ example: 'licence.rejected' }),
  at: z.iso.datetime(),
  actorName: z.string().nullable(),
  reason: z.string().nullable(),
})

export type LicenceHistoryEntry = z.infer<typeof licenceHistoryEntrySchema>

/** GET /api/v1/admin/licence-requests/{driverId} */
export const licenceDetailSchema = licenceQueueItemSchema
  .extend({
    licenceExpiry: z.iso.date().nullable(),
    statusReason: z.string().nullable(),
    decidedBy: z.string().nullable(),
    decidedAt: z.iso.datetime().nullable(),
    /** The registered jeep whose permit number equals the one the driver typed, if any. */
    matchingJeep: jeepSchema.nullable(),
    /** Newest first, from the audit log. */
    history: z.array(licenceHistoryEntrySchema),
  })
  .meta({ id: 'LicenceDetail' })

export type LicenceDetail = z.infer<typeof licenceDetailSchema>

/** The four checks on A-03. The keys are the API contract; the labels are what admins read. */
export const LICENCE_CHECKS = {
  licenceMatchesRecord: 'The licence number matches the DWC record',
  licenceNotExpired: 'The licence has not expired',
  permitMatchesJeep: 'The jeep permit is valid and matches the registered jeep',
  identityConfirmed: 'The name and phone number are confirmed',
} as const

export type LicenceCheck = keyof typeof LICENCE_CHECKS

const ticked = z.literal(true, 'Complete all four checks before approving.')

/** Sent to the driver, so it must say something (TC104). Short enough for a text message. */
export const decisionReasonSchema = z
  .string('A reason is required.')
  .trim()
  .min(1, 'A reason is required.')
  .max(300, 'Keep the reason under 300 characters. It is sent as a text message.')

/**
 * What the admin was looking at when they decided. A driver may correct their details while an
 * admin is reading them; if these no longer match, the API refuses the decision (409), so
 * nobody can approve a licence number they have not seen.
 */
const reviewed = z.object({ licenceNo: z.string(), jeepPermitNo: z.string().nullable() })
const licenceExpiry = z.iso.date('Enter the expiry date printed on the licence.')

/** PATCH /api/v1/admin/licence-requests/{driverId} */
export const licenceDecisionSchema = z
  .discriminatedUnion('decision', [
    z.object({
      decision: z.literal('approve'),
      reviewed,
      licenceExpiry,
      checks: z.object({
        licenceMatchesRecord: ticked,
        licenceNotExpired: ticked,
        permitMatchesJeep: ticked,
        identityConfirmed: ticked,
      } satisfies Record<LicenceCheck, typeof ticked>),
    }),
    z.object({ decision: z.literal('reject'), reviewed, reason: decisionReasonSchema }),
    z.object({ decision: z.literal('suspend'), reviewed, reason: decisionReasonSchema }),
    z.object({ decision: z.literal('reinstate'), reviewed, licenceExpiry }),
  ])
  .meta({ id: 'LicenceDecision' })

export type LicenceDecision = z.infer<typeof licenceDecisionSchema>

/** POST /api/v1/admin/vehicles: register a jeep, with or without an operator. */
export const registerJeepRequestSchema = z
  .object({
    regNo: documentNumber('registration number', 20),
    permitNo: documentNumber('jeep permit number'),
    seats: z.coerce
      .number('Enter the number of seats.')
      .int('Enter a whole number.')
      .min(1, 'A jeep has at least 1 seat.')
      .max(12, 'A jeep has at most 12 seats.'),
    operatorId: z.uuid('Choose an operator from the list.').nullable(),
  })
  .meta({ id: 'RegisterJeepRequest' })

export type RegisterJeepRequest = z.input<typeof registerJeepRequestSchema>

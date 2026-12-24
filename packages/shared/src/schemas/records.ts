import { z } from 'zod'
import { LICENCE_STATUSES, OPERATOR_STATUSES } from '../statuses.ts'
import { documentNumber, fullNameSchema, sriLankanMobileSchema } from './driverAuth.ts'
import {
  licenceQueueQuerySchema,
  operatorOptionSchema,
  registerJeepRequestSchema,
} from './licenceAdmin.ts'

// US02: the driver, jeep and operator records an admin keeps after a licence is approved.
//
// Every record has a `version` that goes up with each edit. An edit sends back the version it
// started from; if somebody else saved in between, the API answers 409 instead of overwriting.
//
// Nothing here can be deleted: old bookings and audit entries point to these records. A jeep is
// retired and an operator is suspended instead.

const version = z.number().int().min(1)

/** GET /api/v1/admin/drivers, /vehicles and /operators: ?search=&page=1&limit=20 */
export const recordsQuerySchema = licenceQueueQuerySchema.omit({ status: true })
export type RecordsQuery = z.infer<typeof recordsQuerySchema>

/** One page of records. `total` counts the matches over all pages. */
const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
  })

export interface RecordsPage<T> {
  items: T[]
  page: number
  limit: number
  total: number
}

// ---- Drivers ----

export const driverRecordSchema = z
  .object({
    driverId: z.uuid(),
    fullName: z.string(),
    phone: z.string().nullable(),
    licenceNo: z.string(),
    licenceStatus: z.enum(LICENCE_STATUSES),
    licenceExpiry: z.iso.date().nullable(),
    /** The jeep this driver books sessions with. null until the licence is approved. */
    jeep: z.object({ regNo: z.string(), retired: z.boolean() }).nullable(),
    operatorName: z.string().nullable(),
    version,
  })
  .meta({ id: 'DriverRecord' })
export type DriverRecord = z.infer<typeof driverRecordSchema>
export const driverRecordsPageSchema = pageOf(driverRecordSchema).meta({ id: 'DriverRecordsPage' })

/** PUT /api/v1/admin/drivers/{driverId} */
export const updateDriverRequestSchema = z
  .object({
    version,
    fullName: fullNameSchema,
    /** The driver signs in with this number, so changing it signs them out everywhere. */
    phone: sriLankanMobileSchema,
    /** null only while the licence is pending or rejected. */
    licenceExpiry: z.iso.date('Enter the expiry date printed on the licence.').nullable(),
    jeepRegNo: documentNumber('registration number', 20).nullable(),
  })
  .meta({ id: 'UpdateDriverRequest' })
export type UpdateDriverRequest = z.input<typeof updateDriverRequestSchema>
export type DriverEdit = z.output<typeof updateDriverRequestSchema>

// ---- Jeeps ----

export const vehicleRecordSchema = z
  .object({
    vehicleId: z.uuid(),
    regNo: z.string(),
    permitNo: z.string(),
    seats: z.number().int(),
    /** null = an independent driver's own jeep. */
    operator: operatorOptionSchema.nullable(),
    /** A retired jeep keeps its history but cannot be booked or given to a driver. */
    retired: z.boolean(),
    /** Names of the drivers linked to this jeep. */
    drivers: z.array(z.string()),
    version,
  })
  .meta({ id: 'VehicleRecord' })
export type VehicleRecord = z.infer<typeof vehicleRecordSchema>
export const vehicleRecordsPageSchema = pageOf(vehicleRecordSchema).meta({
  id: 'VehicleRecordsPage',
})

/** PUT /api/v1/admin/vehicles/{vehicleId} */
export const updateVehicleRequestSchema = registerJeepRequestSchema
  .extend({ version, retired: z.boolean() })
  .meta({ id: 'UpdateVehicleRequest' })
export type UpdateVehicleRequest = z.input<typeof updateVehicleRequestSchema>
export type VehicleEdit = z.output<typeof updateVehicleRequestSchema>

// ---- Operators ----

export const operatorRecordSchema = z
  .object({
    operatorId: z.uuid(),
    name: z.string(),
    permitNo: z.string(),
    status: z.enum(OPERATOR_STATUSES),
    owner: z.object({ fullName: z.string(), phone: z.string().nullable() }),
    /** Jeeps in use (retired ones are not counted). */
    jeepCount: z.number().int(),
    /** Drivers with an approved licence. */
    driverCount: z.number().int(),
    version,
  })
  .meta({ id: 'OperatorRecord' })
export type OperatorRecord = z.infer<typeof operatorRecordSchema>
export const operatorRecordsPageSchema = pageOf(operatorRecordSchema).meta({
  id: 'OperatorRecordsPage',
})

/** POST /api/v1/admin/operators */
export const createOperatorRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter the operator name.')
      .max(120, 'Keep the name under 120 characters.'),
    permitNo: documentNumber('operator permit number'),
    /** Only active operators are shown to visitors (US04). */
    status: z.enum(OPERATOR_STATUSES, 'Choose a status.'),
    /** The owner is found by phone number and must already have a driver account. */
    ownerPhone: sriLankanMobileSchema,
  })
  .meta({ id: 'CreateOperatorRequest' })
export type CreateOperatorRequest = z.input<typeof createOperatorRequestSchema>
export type NewOperator = z.output<typeof createOperatorRequestSchema>

/** PUT /api/v1/admin/operators/{operatorId} */
export const updateOperatorRequestSchema = createOperatorRequestSchema
  .extend({ version })
  .meta({ id: 'UpdateOperatorRequest' })
export type UpdateOperatorRequest = z.input<typeof updateOperatorRequestSchema>
export type OperatorEdit = z.output<typeof updateOperatorRequestSchema>

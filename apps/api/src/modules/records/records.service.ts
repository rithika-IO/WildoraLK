import {
  colomboDate,
  type DriverEdit,
  type DriverRecord,
  type NewOperator,
  type OperatorEdit,
  type OperatorRecord,
  type RecordsPage,
  type RecordsQuery,
  type VehicleEdit,
  type VehicleRecord,
} from '@wildoralk/shared'
import type { Logger } from 'pino'
import { uniqueViolation } from '../../db/errors.ts'
import { AppError, conflict, notFound } from '../../lib/errors.ts'
import type {
  DriverFacts,
  OperatorFacts,
  OwnerFacts,
  RecordsRepository,
  VehicleFacts,
} from './records.repository.ts'

export interface RecordsServiceDeps {
  records: RecordsRepository
  logger: Logger
  now?: () => Date
}

/** A problem with one field, so the form can show the message next to it. */
const invalid = (path: string, message: string) =>
  new AppError(400, 'VALIDATION_FAILED', message, [{ path, message }])

function assertVersion(current: number, edited: number) {
  if (current !== edited) {
    throw conflict('Somebody else changed this record while you were editing. Reload to see it.')
  }
}

// The rules are pure functions: facts in, nothing or an error out. No database, so every rule
// is tested in milliseconds.

export function checkDriverEdit(facts: DriverFacts, edit: DriverEdit, now: Date): void {
  assertVersion(facts.version, edit.version)

  if (facts.licenceStatus === 'pending' || facts.licenceStatus === 'rejected') {
    // The jeep and the expiry date are recorded by the approval, after the four checks.
    const sameJeep = (facts.chosenJeep?.vehicleId ?? null) === facts.vehicleId
    const typedUnknownJeep = edit.jeepRegNo !== null && facts.chosenJeep === null
    if (!sameJeep || typedUnknownJeep || edit.licenceExpiry !== facts.licenceExpiry) {
      throw conflict('Approve the licence first. The jeep and expiry date are set there.')
    }
    return
  }

  const { licenceExpiry, jeepRegNo } = edit
  if (!licenceExpiry) throw invalid('licenceExpiry', 'Enter the licence expiry date.')
  if (licenceExpiry !== facts.licenceExpiry) {
    if (licenceExpiry < colomboDate(now)) {
      throw invalid('licenceExpiry', 'This date has passed. Enter the date on the new licence.')
    }
    const tooLate = facts.bookedDates.find((date) => date > licenceExpiry)
    if (tooLate) {
      throw invalid(
        'licenceExpiry',
        `The driver has a session booked on ${tooLate}, after this date.`,
      )
    }
  }

  if (!jeepRegNo) throw invalid('jeepRegNo', 'An approved driver needs a jeep.')
  const jeep = facts.chosenJeep
  if (!jeep) throw invalid('jeepRegNo', 'No jeep has this registration number.')
  if (jeep.retired && jeep.vehicleId !== facts.vehicleId) {
    throw invalid('jeepRegNo', 'This jeep is retired. Choose another one.')
  }
}

export function checkVehicleEdit(facts: VehicleFacts, edit: VehicleEdit): void {
  assertVersion(facts.version, edit.version)
  // A jeep may stay with a suspended operator, but none may join one.
  if (edit.operatorId && edit.operatorId !== facts.operatorId) {
    if (!facts.chosenOperator || facts.chosenOperator.status === 'suspended') {
      throw invalid('operatorId', 'Choose an operator from the list.')
    }
  }
  if (edit.retired && !facts.retired && facts.approvedDrivers.length > 0) {
    throw conflict(
      `This jeep is used by ${facts.approvedDrivers.join(', ')}. Give them another jeep first.`,
    )
  }
}

export function checkOwner(owner: OwnerFacts | null): OwnerFacts {
  if (!owner) throw invalid('ownerPhone', 'No driver account has this phone number.')
  return owner
}

export function checkOperatorEdit(facts: OperatorFacts, edit: OperatorEdit): OwnerFacts {
  assertVersion(facts.version, edit.version)
  return checkOwner(facts.chosenOwner)
}

/** Duplicates are found by the UNIQUE constraints, which also hold when two admins save at once. */
const DUPLICATES: Record<string, { path: string; message: string }> = {
  users_phone_unique: { path: 'phone', message: 'Another account uses this phone number.' },
  vehicles_reg_no_unique: {
    path: 'regNo',
    message: 'A jeep with this registration number is already registered.',
  },
  vehicles_permit_no_unique: {
    path: 'permitNo',
    message: 'A jeep with this permit number is already registered.',
  },
  operators_permit_no_unique: {
    path: 'permitNo',
    message: 'An operator with this permit number already exists.',
  },
  session_bookings_one_active_per_vehicle: {
    path: 'jeepRegNo',
    message: 'Another driver has booked this jeep for a session this driver has booked too.',
  },
}

export function createRecordsService({
  records,
  logger,
  now = () => new Date(),
}: RecordsServiceDeps) {
  /** Runs a save and turns a broken UNIQUE constraint into a message for the right field. */
  async function save<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write()
    } catch (error) {
      const duplicate = DUPLICATES[uniqueViolation(error) ?? '']
      if (duplicate) throw new AppError(409, 'CONFLICT', duplicate.message, [duplicate])
      throw error
    }
  }

  /** The three record types differ only in how they are listed, found and updated. */
  function crud<Item, Edit>(options: {
    label: string
    list: (query: RecordsQuery) => Promise<{ items: Item[]; total: number }>
    find: (id: string) => Promise<Item | null>
    update: (id: string, edit: Edit, adminId: string) => Promise<boolean>
  }) {
    const missing = () => notFound(`${options.label} not found.`)
    async function get(id: string): Promise<Item> {
      const item = await options.find(id)
      if (!item) throw missing()
      return item
    }
    return {
      get,
      async list(query: RecordsQuery): Promise<RecordsPage<Item>> {
        const { items, total } = await options.list(query)
        return { items, total, page: query.page, limit: query.limit }
      },
      async update(adminId: string, id: string, edit: Edit): Promise<Item> {
        if (!(await save(() => options.update(id, edit, adminId)))) throw missing()
        logger.info({ adminId, id }, `${options.label} record saved`)
        return get(id)
      },
    }
  }

  const operators = crud<OperatorRecord, OperatorEdit>({
    label: 'Operator',
    list: (query) => records.listOperators(query),
    find: (id) => records.findOperator(id),
    update: (id, edit, adminId) =>
      records.updateOperator(id, edit, adminId, (facts) => checkOperatorEdit(facts, edit)),
  })

  return {
    drivers: crud<DriverRecord, DriverEdit>({
      label: 'Driver',
      list: (query) => records.listDrivers(query),
      find: (id) => records.findDriver(id),
      update: (id, edit, adminId) => {
        const at = now()
        return records.updateDriver(id, edit, { adminId, at }, (facts) =>
          checkDriverEdit(facts, edit, at),
        )
      },
    }),
    vehicles: crud<VehicleRecord, VehicleEdit>({
      label: 'Jeep',
      list: (query) => records.listVehicles(query),
      find: (id) => records.findVehicle(id),
      update: (id, edit, adminId) =>
        records.updateVehicle(id, edit, { adminId, at: now() }, (facts) =>
          checkVehicleEdit(facts, edit),
        ),
    }),
    operators: {
      ...operators,
      async create(adminId: string, operator: NewOperator): Promise<OperatorRecord> {
        return operators.get(
          await save(() => records.createOperator(operator, adminId, checkOwner)),
        )
      },
    },
  }
}

export type RecordsService = ReturnType<typeof createRecordsService>

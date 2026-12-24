import type {
  DriverEdit,
  DriverRecord,
  LicenceStatus,
  NewOperator,
  OperatorEdit,
  OperatorRecord,
  OperatorStatus,
  RecordsQuery,
  VehicleEdit,
  VehicleRecord,
} from '@wildoralk/shared'
import { and, asc, count, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Database } from '../../db/client.ts'
import {
  auditLogs,
  driverProfiles,
  operators,
  refreshTokens,
  users,
  vehicles,
} from '../../db/schema/index.ts'
import { contains, phoneContains } from '../../db/search.ts'
import { findFutureBookings, moveFutureBookings } from '../sessions/sessions.repository.ts'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

// The "facts" are what the rules in records.service.ts need to know. They are read while the
// rows are locked, so they are still true when the change is written.

export interface JeepFacts {
  vehicleId: string
  regNo: string
  permitNo: string
  operatorId: string | null
  retired: boolean
}

export interface DriverFacts {
  version: number
  fullName: string
  phone: string | null
  licenceStatus: LicenceStatus
  licenceExpiry: string | null
  vehicleId: string | null
  /** The jeep with the registration number the admin typed, if there is one. */
  chosenJeep: JeepFacts | null
  /** Dates of sessions this driver has booked and that have not started. */
  bookedDates: string[]
}

export interface VehicleFacts extends JeepFacts {
  version: number
  seats: number
  /** Names of approved drivers who use this jeep. */
  approvedDrivers: string[]
  /** The operator the admin chose, if any. */
  chosenOperator: { status: OperatorStatus } | null
}

export interface OwnerFacts {
  userId: string
}

export interface OperatorFacts {
  version: number
  name: string
  permitNo: string
  status: OperatorStatus
  ownerUserId: string
  /** The driver account with the phone number the admin typed, if there is one. */
  chosenOwner: OwnerFacts | null
}

/** The fields that differ, before and after, for the audit log. null = nothing changed. */
export function difference<T extends Record<string, unknown>>(before: T, after: T) {
  const changed = Object.keys(after).filter((key) => before[key] !== after[key])
  if (changed.length === 0) return null
  const pick = (source: T) => Object.fromEntries(changed.map((key) => [key, source[key]]))
  return { oldValue: pick(before), newValue: pick(after) }
}

/** Database access for the admin's driver, jeep and operator records (US02). */
export function createRecordsRepository(db: Database) {
  const owners = alias(users, 'owners')

  // ---- Reading. Each record has one query, used by both the list and the single page. ----

  const driverQuery = () =>
    db
      .select({
        driverId: driverProfiles.driverId,
        fullName: users.fullName,
        phone: users.phone,
        licenceNo: driverProfiles.licenceNo,
        licenceStatus: driverProfiles.licenceStatus,
        licenceExpiry: driverProfiles.licenceExpiry,
        regNo: vehicles.regNo,
        retiredAt: vehicles.retiredAt,
        operatorName: operators.name,
        version: driverProfiles.version,
      })
      .from(driverProfiles)
      .innerJoin(users, eq(users.userId, driverProfiles.userId))
      .leftJoin(vehicles, eq(vehicles.vehicleId, driverProfiles.vehicleId))
      .leftJoin(operators, eq(operators.operatorId, driverProfiles.operatorId))
      .$dynamic()

  const vehicleQuery = () =>
    db
      .select({
        vehicleId: vehicles.vehicleId,
        regNo: vehicles.regNo,
        permitNo: vehicles.permitNo,
        seats: vehicles.seats,
        operator: {
          operatorId: operators.operatorId,
          name: operators.name,
          status: operators.status,
        },
        retired: sql<boolean>`${vehicles.retiredAt} IS NOT NULL`,
        drivers: sql<string[]>`ARRAY(
          SELECT u.full_name FROM driver_profiles d JOIN users u ON u.user_id = d.user_id
          WHERE d.vehicle_id = "vehicles"."vehicle_id" ORDER BY u.full_name)`,
        version: vehicles.version,
      })
      .from(vehicles)
      .leftJoin(operators, eq(operators.operatorId, vehicles.operatorId))
      .$dynamic()

  const operatorQuery = () =>
    db
      .select({
        operatorId: operators.operatorId,
        name: operators.name,
        permitNo: operators.permitNo,
        status: operators.status,
        owner: { fullName: owners.fullName, phone: owners.phone },
        jeepCount: sql<number>`(SELECT count(*)::int FROM vehicles v
          WHERE v.operator_id = "operators"."operator_id" AND v.retired_at IS NULL)`,
        driverCount: sql<number>`(SELECT count(*)::int FROM driver_profiles d
          WHERE d.operator_id = "operators"."operator_id" AND d.licence_status = 'approved')`,
        version: operators.version,
      })
      .from(operators)
      .innerJoin(owners, eq(owners.userId, operators.ownerUserId))
      .$dynamic()

  type DriverRow = Awaited<ReturnType<typeof driverQuery>>[number]
  const toDriver = ({ regNo, retiredAt, ...row }: DriverRow): DriverRecord => ({
    ...row,
    jeep: regNo === null ? null : { regNo, retired: retiredAt !== null },
  })

  const offset = ({ page, limit }: RecordsQuery) => (page - 1) * limit

  // ---- Writing ----

  async function audit(
    tx: Transaction,
    entry: {
      actorId: string
      action: string
      targetTable: string
      targetId: string
      oldValue?: unknown
      newValue: unknown
    },
  ) {
    await tx.insert(auditLogs).values(entry)
  }

  async function findOwner(tx: Transaction, phone: string): Promise<OwnerFacts | null> {
    const [row] = await tx
      .select({ userId: users.userId })
      .from(users)
      .where(and(eq(users.phone, phone), eq(users.role, 'driver')))
    return row ?? null
  }

  return {
    async listDrivers(query: RecordsQuery) {
      const where: SQL | undefined = query.search
        ? or(
            contains(users.fullName, query.search),
            contains(driverProfiles.licenceNo, query.search),
            contains(vehicles.regNo, query.search),
            contains(operators.name, query.search),
            phoneContains(users.phone, query.search),
          )
        : undefined
      const rows = await driverQuery()
        .where(where)
        .orderBy(asc(users.fullName), asc(driverProfiles.driverId))
        .limit(query.limit)
        .offset(offset(query))
      const [totals] = await db
        .select({ value: count() })
        .from(driverProfiles)
        .innerJoin(users, eq(users.userId, driverProfiles.userId))
        .leftJoin(vehicles, eq(vehicles.vehicleId, driverProfiles.vehicleId))
        .leftJoin(operators, eq(operators.operatorId, driverProfiles.operatorId))
        .where(where)
      return { items: rows.map(toDriver), total: totals?.value ?? 0 }
    },

    async listVehicles(query: RecordsQuery) {
      const where: SQL | undefined = query.search
        ? or(
            contains(vehicles.regNo, query.search),
            contains(vehicles.permitNo, query.search),
            contains(operators.name, query.search),
          )
        : undefined
      const items: VehicleRecord[] = await vehicleQuery()
        .where(where)
        .orderBy(asc(vehicles.regNo))
        .limit(query.limit)
        .offset(offset(query))
      const [totals] = await db
        .select({ value: count() })
        .from(vehicles)
        .leftJoin(operators, eq(operators.operatorId, vehicles.operatorId))
        .where(where)
      return { items, total: totals?.value ?? 0 }
    },

    async listOperators(query: RecordsQuery) {
      const where: SQL | undefined = query.search
        ? or(
            contains(operators.name, query.search),
            contains(operators.permitNo, query.search),
            contains(owners.fullName, query.search),
          )
        : undefined
      const items: OperatorRecord[] = await operatorQuery()
        .where(where)
        .orderBy(asc(operators.name), asc(operators.operatorId))
        .limit(query.limit)
        .offset(offset(query))
      const [totals] = await db
        .select({ value: count() })
        .from(operators)
        .innerJoin(owners, eq(owners.userId, operators.ownerUserId))
        .where(where)
      return { items, total: totals?.value ?? 0 }
    },

    async findDriver(driverId: string): Promise<DriverRecord | null> {
      const [row] = await driverQuery().where(eq(driverProfiles.driverId, driverId))
      return row ? toDriver(row) : null
    },

    async findVehicle(vehicleId: string): Promise<VehicleRecord | null> {
      const [row] = await vehicleQuery().where(eq(vehicles.vehicleId, vehicleId))
      return row ?? null
    },

    async findOperator(operatorId: string): Promise<OperatorRecord | null> {
      const [row] = await operatorQuery().where(eq(operators.operatorId, operatorId))
      return row ?? null
    },

    /**
     * Saves a driver's details. `check` holds the rules and throws to refuse. Returns false if
     * there is no such driver.
     *
     * Rows are always locked in the order driver, then jeep (bookings and approvals do the
     * same), so two requests cannot each hold what the other one is waiting for.
     */
    async updateDriver(
      driverId: string,
      edit: DriverEdit,
      { adminId, at }: { adminId: string; at: Date },
      check: (facts: DriverFacts) => void,
    ): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [driver] = await tx
          .select({
            userId: users.userId,
            fullName: users.fullName,
            phone: users.phone,
            version: driverProfiles.version,
            licenceStatus: driverProfiles.licenceStatus,
            licenceExpiry: driverProfiles.licenceExpiry,
            vehicleId: driverProfiles.vehicleId,
          })
          .from(driverProfiles)
          .innerJoin(users, eq(users.userId, driverProfiles.userId))
          .where(eq(driverProfiles.driverId, driverId))
          .for('update')
        if (!driver) return false

        const [row] = edit.jeepRegNo
          ? await tx.select().from(vehicles).where(eq(vehicles.regNo, edit.jeepRegNo)).for('share')
          : []
        const chosenJeep = row ? { ...row, retired: row.retiredAt !== null } : null
        const bookings = await findFutureBookings(tx, driverId, at)
        check({ ...driver, chosenJeep, bookedDates: bookings.map((b) => b.date) })

        const change = difference(
          {
            fullName: driver.fullName,
            phone: driver.phone,
            licenceExpiry: driver.licenceExpiry,
            vehicleId: driver.vehicleId,
          },
          {
            fullName: edit.fullName,
            phone: edit.phone,
            licenceExpiry: edit.licenceExpiry,
            vehicleId: chosenJeep?.vehicleId ?? null,
          },
        )
        if (!change) return true

        await tx
          .update(users)
          .set({ fullName: edit.fullName, phone: edit.phone, updatedAt: at })
          .where(eq(users.userId, driver.userId))
        await tx
          .update(driverProfiles)
          .set({
            licenceExpiry: edit.licenceExpiry,
            // The driver's operator and permit always follow the jeep.
            ...(chosenJeep && {
              vehicleId: chosenJeep.vehicleId,
              operatorId: chosenJeep.operatorId,
              jeepPermitNo: chosenJeep.permitNo,
            }),
            version: driver.version + 1,
          })
          .where(eq(driverProfiles.driverId, driverId))

        const jeepChanged = chosenJeep !== null && chosenJeep.vehicleId !== driver.vehicleId
        const movedBookings = jeepChanged
          ? await moveFutureBookings(tx, driverId, chosenJeep.vehicleId, at)
          : 0
        // The phone number is how a driver signs in. Whoever holds the old one must be signed out.
        if (edit.phone !== driver.phone) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: at })
            .where(and(eq(refreshTokens.userId, driver.userId), isNull(refreshTokens.revokedAt)))
        }
        await audit(tx, {
          actorId: adminId,
          action: 'driver.updated',
          targetTable: 'driver_profiles',
          targetId: driverId,
          oldValue: change.oldValue,
          newValue: { ...change.newValue, ...(movedBookings > 0 && { movedBookings }) },
        })
        return true
      })
    },

    async updateVehicle(
      vehicleId: string,
      edit: VehicleEdit,
      { adminId, at }: { adminId: string; at: Date },
      check: (facts: VehicleFacts) => void,
    ): Promise<boolean> {
      return db.transaction(async (tx) => {
        const lockDrivers = () =>
          tx
            .select({ fullName: users.fullName, licenceStatus: driverProfiles.licenceStatus })
            .from(driverProfiles)
            .innerJoin(users, eq(users.userId, driverProfiles.userId))
            .where(eq(driverProfiles.vehicleId, vehicleId))
            .orderBy(asc(driverProfiles.driverId))
            .for('update', { of: driverProfiles })
        await lockDrivers() // drivers first, then the jeep: see updateDriver
        const [vehicle] = await tx
          .select()
          .from(vehicles)
          .where(eq(vehicles.vehicleId, vehicleId))
          .for('update')
        if (!vehicle) return false
        // Read again: a driver may have been given this jeep just before we locked it.
        const linked = await lockDrivers()

        const [chosenOperator] = edit.operatorId
          ? await tx
              .select({ status: operators.status })
              .from(operators)
              .where(eq(operators.operatorId, edit.operatorId))
          : []
        const retired = vehicle.retiredAt !== null
        check({
          ...vehicle,
          retired,
          approvedDrivers: linked
            .filter((d) => d.licenceStatus === 'approved')
            .map((d) => d.fullName),
          chosenOperator: chosenOperator ?? null,
        })

        const { regNo, permitNo, seats, operatorId } = edit
        const change = difference(
          {
            regNo: vehicle.regNo,
            permitNo: vehicle.permitNo,
            seats: vehicle.seats,
            operatorId: vehicle.operatorId,
            retired,
          },
          { regNo, permitNo, seats, operatorId, retired: edit.retired },
        )
        if (!change) return true

        await tx
          .update(vehicles)
          .set({
            regNo,
            permitNo,
            seats,
            operatorId,
            ...(edit.retired !== retired && { retiredAt: edit.retired ? at : null }),
            version: vehicle.version + 1,
          })
          .where(eq(vehicles.vehicleId, vehicleId))
        await tx
          .update(driverProfiles)
          .set({ operatorId, jeepPermitNo: permitNo })
          .where(eq(driverProfiles.vehicleId, vehicleId))
        await audit(tx, {
          actorId: adminId,
          action: 'vehicle.updated',
          targetTable: 'vehicles',
          targetId: vehicleId,
          ...change,
        })
        return true
      })
    },

    async createOperator(
      { ownerPhone, ...details }: NewOperator,
      adminId: string,
      check: (owner: OwnerFacts | null) => OwnerFacts,
    ): Promise<string> {
      return db.transaction(async (tx) => {
        const owner = check(await findOwner(tx, ownerPhone))
        const values = { ...details, ownerUserId: owner.userId }
        const [row] = await tx
          .insert(operators)
          .values(values)
          .returning({ operatorId: operators.operatorId })
        if (!row) throw new Error('Insert into operators returned no row')
        await audit(tx, {
          actorId: adminId,
          action: 'operator.created',
          targetTable: 'operators',
          targetId: row.operatorId,
          newValue: values,
        })
        return row.operatorId
      })
    },

    async updateOperator(
      operatorId: string,
      edit: OperatorEdit,
      adminId: string,
      check: (facts: OperatorFacts) => OwnerFacts,
    ): Promise<boolean> {
      return db.transaction(async (tx) => {
        const [operator] = await tx
          .select()
          .from(operators)
          .where(eq(operators.operatorId, operatorId))
          .for('update')
        if (!operator) return false
        const owner = check({ ...operator, chosenOwner: await findOwner(tx, edit.ownerPhone) })

        const { name, permitNo, status, ownerUserId } = operator
        const next = {
          name: edit.name,
          permitNo: edit.permitNo,
          status: edit.status,
          ownerUserId: owner.userId,
        }
        const change = difference({ name, permitNo, status, ownerUserId }, next)
        if (!change) return true
        await tx
          .update(operators)
          .set({ ...next, version: operator.version + 1 })
          .where(eq(operators.operatorId, operatorId))
        await audit(tx, {
          actorId: adminId,
          action: 'operator.updated',
          targetTable: 'operators',
          targetId: operatorId,
          ...change,
        })
        return true
      })
    },
  }
}

export type RecordsRepository = ReturnType<typeof createRecordsRepository>

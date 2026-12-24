import {
  LICENCE_STATUSES,
  type Jeep,
  type LicenceHistoryEntry,
  type LicenceQueueItem,
  type LicenceQueueQuery,
  type LicenceStatus,
  type OperatorOption,
} from '@wildoralk/shared'
import { and, asc, count, desc, eq, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Database } from '../../db/client.ts'
import { auditLogs, driverProfiles, operators, users, vehicles } from '../../db/schema/index.ts'
import { contains, phoneContains } from '../../db/search.ts'
import { cancelFutureBookings } from '../sessions/sessions.repository.ts'

export interface LicenceRecord extends LicenceQueueItem {
  licenceExpiry: string | null
  statusReason: string | null
  decidedBy: string | null
  decidedAt: string | null
}

export interface DecisionToSave {
  driverId: string
  adminId: string
  at: Date
  /** The update only happens if the row still looks like this. */
  expected: { status: LicenceStatus; licenceNo: string; jeepPermitNo: string | null }
  next: {
    status: LicenceStatus
    reason: string | null
    licenceExpiry?: string
    /** Set on approval: the jeep and its operator. */
    link?: { vehicleId: string; operatorId: string | null }
  }
  auditAction: string
}

/** Thrown inside the approval transaction, so everything already written is rolled back. */
export class JeepChangedError extends Error {}

export interface NewJeep {
  regNo: string
  permitNo: string
  seats: number
  operatorId: string | null
}

function searchFilter(search: string): SQL | undefined {
  if (!search) return undefined
  return or(
    contains(users.fullName, search),
    contains(driverProfiles.licenceNo, search),
    contains(driverProfiles.jeepPermitNo, search),
    phoneContains(users.phone, search),
  )
}

const queueColumns = {
  driverId: driverProfiles.driverId,
  fullName: users.fullName,
  phone: users.phone,
  licenceNo: driverProfiles.licenceNo,
  jeepPermitNo: driverProfiles.jeepPermitNo,
  licenceStatus: driverProfiles.licenceStatus,
  submittedAt: driverProfiles.submittedAt,
}

/** Database access for licence decisions and jeeps (US02). */
export function createLicencesRepository(db: Database) {
  return {
    async findPage({ status, search, page, limit }: LicenceQueueQuery) {
      const where = and(eq(driverProfiles.licenceStatus, status), searchFilter(search))
      const rows = await db
        .select(queueColumns)
        .from(driverProfiles)
        .innerJoin(users, eq(users.userId, driverProfiles.userId))
        .where(where)
        // Waiting drivers: oldest first, so nobody is skipped. Decided ones: newest decision
        // first. driver_id breaks ties, so a row never appears on two pages.
        .orderBy(
          status === 'pending' ? asc(driverProfiles.submittedAt) : desc(driverProfiles.verifiedAt),
          asc(driverProfiles.driverId),
        )
        .limit(limit)
        .offset((page - 1) * limit)
      const [totals] = await db
        .select({ value: count() })
        .from(driverProfiles)
        .innerJoin(users, eq(users.userId, driverProfiles.userId))
        .where(where)
      return {
        items: rows.map((row) => ({ ...row, submittedAt: row.submittedAt.toISOString() })),
        total: totals?.value ?? 0,
      }
    },

    async countByStatus(): Promise<Record<LicenceStatus, number>> {
      const rows = await db
        .select({ status: driverProfiles.licenceStatus, value: count() })
        .from(driverProfiles)
        .groupBy(driverProfiles.licenceStatus)
      const found = new Map(rows.map((row) => [row.status, row.value]))
      // GROUP BY returns no row for an empty status, so fill those in with 0.
      return Object.fromEntries(LICENCE_STATUSES.map((s) => [s, found.get(s) ?? 0])) as Record<
        LicenceStatus,
        number
      >
    },

    async findRecord(driverId: string): Promise<LicenceRecord | null> {
      const admins = alias(users, 'admins') // the users table a second time, for the decider
      const [row] = await db
        .select({
          ...queueColumns,
          licenceExpiry: driverProfiles.licenceExpiry,
          statusReason: driverProfiles.statusReason,
          decidedBy: admins.fullName,
          decidedAt: driverProfiles.verifiedAt,
        })
        .from(driverProfiles)
        .innerJoin(users, eq(users.userId, driverProfiles.userId))
        .leftJoin(admins, eq(admins.userId, driverProfiles.verifiedBy))
        .where(eq(driverProfiles.driverId, driverId))
      if (!row) return null
      return {
        ...row,
        submittedAt: row.submittedAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
      }
    },

    async findHistory(driverId: string): Promise<LicenceHistoryEntry[]> {
      const rows = await db
        .select({
          action: auditLogs.action,
          at: auditLogs.createdAt,
          actorName: users.fullName,
          newValue: auditLogs.newValue,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.userId, auditLogs.actorId))
        .where(and(eq(auditLogs.targetTable, 'driver_profiles'), eq(auditLogs.targetId, driverId)))
        .orderBy(desc(auditLogs.logId))
        .limit(50)
      return rows.map(({ newValue, at, ...row }) => {
        const reason = (newValue as { reason?: unknown } | null)?.reason
        return {
          ...row,
          at: at.toISOString(),
          reason: typeof reason === 'string' ? reason : null,
        }
      })
    },

    async findJeepByPermit(permitNo: string): Promise<Jeep | null> {
      const [row] = await db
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
        })
        .from(vehicles)
        .leftJoin(operators, eq(operators.operatorId, vehicles.operatorId))
        .where(eq(vehicles.permitNo, permitNo))
      return row ?? null
    },

    /** Operators a new jeep can join. Suspended ones are left out. */
    async listOperators(): Promise<OperatorOption[]> {
      return db
        .select({
          operatorId: operators.operatorId,
          name: operators.name,
          status: operators.status,
        })
        .from(operators)
        .where(ne(operators.status, 'suspended'))
        .orderBy(asc(operators.name))
    },

    /**
     * Saves a decision and its audit entry in one transaction: there is never a decision
     * without a log line. Returns null, changing nothing, if the row no longer matches
     * `expected`. The check is inside the UPDATE itself, so when two admins decide at the same
     * moment PostgreSQL lets exactly one of them through.
     *
     * A suspension also cancels the driver's future bookings, which frees those places.
     */
    async saveDecision({
      driverId,
      adminId,
      at,
      expected,
      next,
      auditAction,
    }: DecisionToSave): Promise<{ cancelledBookings: number } | null> {
      return db.transaction(async (tx) => {
        const updated = await tx
          .update(driverProfiles)
          .set({
            licenceStatus: next.status,
            statusReason: next.reason,
            verifiedBy: adminId,
            verifiedAt: at,
            ...(next.licenceExpiry && { licenceExpiry: next.licenceExpiry }),
            ...next.link,
            version: sql`${driverProfiles.version} + 1`,
          })
          .where(
            and(
              eq(driverProfiles.driverId, driverId),
              eq(driverProfiles.licenceStatus, expected.status),
              eq(driverProfiles.licenceNo, expected.licenceNo),
              expected.jeepPermitNo === null
                ? isNull(driverProfiles.jeepPermitNo)
                : eq(driverProfiles.jeepPermitNo, expected.jeepPermitNo),
            ),
          )
          .returning({ driverId: driverProfiles.driverId })
        if (updated.length === 0) return null

        if (next.link && expected.jeepPermitNo) {
          // FOR SHARE: the jeep cannot be retired or moved to another operator until this
          // approval is saved. If that has just happened, undo everything.
          const [jeep] = await tx
            .select({ operatorId: vehicles.operatorId })
            .from(vehicles)
            .where(
              and(
                eq(vehicles.vehicleId, next.link.vehicleId),
                eq(vehicles.permitNo, expected.jeepPermitNo),
                isNull(vehicles.retiredAt),
              ),
            )
            .for('share')
          if (jeep?.operatorId !== next.link.operatorId) throw new JeepChangedError()
        }

        const cancelledBookings =
          next.status === 'suspended' ? await cancelFutureBookings(tx, driverId, at) : 0

        await tx.insert(auditLogs).values({
          actorId: adminId,
          action: auditAction,
          targetTable: 'driver_profiles',
          targetId: driverId,
          oldValue: { licenceStatus: expected.status },
          newValue: {
            licenceStatus: next.status,
            licenceNo: expected.licenceNo,
            jeepPermitNo: expected.jeepPermitNo,
            ...(next.reason && { reason: next.reason }),
            ...(next.licenceExpiry && { licenceExpiry: next.licenceExpiry }),
            ...next.link,
            ...(cancelledBookings > 0 && { cancelledBookings }),
          },
        })
        return { cancelledBookings }
      })
    },

    async createJeep(jeep: NewJeep, adminId: string): Promise<void> {
      await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(vehicles)
          .values(jeep)
          .returning({ vehicleId: vehicles.vehicleId })
        if (!row) throw new Error('Insert into vehicles returned no row')
        await tx.insert(auditLogs).values({
          actorId: adminId,
          action: 'vehicle.created',
          targetTable: 'vehicles',
          targetId: row.vehicleId,
          newValue: jeep,
        })
      })
    },
  }
}

export type LicencesRepository = ReturnType<typeof createLicencesRepository>

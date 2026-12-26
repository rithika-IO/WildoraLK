import type { AuthUser, DriverSummary } from '@wildoralk/shared'
import { and, eq, inArray, ne } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { auditLogs, driverProfiles, users } from '../../db/schema/index.ts'

export interface NewDriver {
  fullName: string
  phone: string
  licenceNo: string
  jeepPermitNo: string
}

const authUserColumns = {
  userId: users.userId,
  role: users.role,
  fullName: users.fullName,
  email: users.email,
  phone: users.phone,
}

/** Database access for driver accounts (US01). */
export function createDriversRepository(db: Database) {
  return {
    async phoneInUse(phone: string): Promise<boolean> {
      const rows = await db
        .select({ id: users.userId })
        .from(users)
        .where(eq(users.phone, phone))
        .limit(1)
      return rows.length > 0
    },

    /** `exceptUserId` lets a driver keep their own licence number when resubmitting. */
    async licenceInUse(licenceNo: string, exceptUserId?: string): Promise<boolean> {
      const rows = await db
        .select({ id: driverProfiles.driverId })
        .from(driverProfiles)
        .where(
          exceptUserId
            ? and(eq(driverProfiles.licenceNo, licenceNo), ne(driverProfiles.userId, exceptUserId))
            : eq(driverProfiles.licenceNo, licenceNo),
        )
        .limit(1)
      return rows.length > 0
    },

    /**
     * Creates the user and their pending driver profile in ONE transaction: either both rows
     * exist afterwards or neither does, so we can never end up with a half-created account.
     */
    async createPendingDriver(driver: NewDriver): Promise<AuthUser> {
      return db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ role: 'driver', fullName: driver.fullName, phone: driver.phone })
          .returning(authUserColumns)
        if (!user) throw new Error('Insert into users returned no row')
        await tx.insert(driverProfiles).values({
          userId: user.userId,
          licenceNo: driver.licenceNo,
          jeepPermitNo: driver.jeepPermitNo,
        })
        return user
      })
    },

    async findDriverUserByPhone(phone: string): Promise<AuthUser | null> {
      const [user] = await db
        .select(authUserColumns)
        .from(users)
        .where(and(eq(users.phone, phone), eq(users.role, 'driver')))
      return user ?? null
    },

    /**
     * New licence details go back into the admin queue as "pending". The old decision is
     * cleared from the profile but kept in the audit log, which is never edited.
     * Returns false if an admin approved or suspended the driver a moment earlier: the status
     * is checked inside the UPDATE, so a resubmission can never undo a suspension.
     */
    async resubmit(
      userId: string,
      previous: Pick<DriverSummary, 'driverId' | 'jeepPermitNo' | 'licenceNo' | 'licenceStatus'>,
      details: { licenceNo: string; jeepPermitNo: string },
    ): Promise<boolean> {
      return db.transaction(async (tx) => {
        const updated = await tx
          .update(driverProfiles)
          .set({
            licenceNo: details.licenceNo,
            jeepPermitNo: details.jeepPermitNo,
            licenceStatus: 'pending',
            statusReason: null,
            verifiedBy: null,
            verifiedAt: null,
            // After a rejection they join the back of the queue; a fix while waiting keeps the place.
            ...(previous.licenceStatus === 'rejected' && { submittedAt: new Date() }),
          })
          .where(
            and(
              eq(driverProfiles.userId, userId),
              inArray(driverProfiles.licenceStatus, ['pending', 'rejected']),
            ),
          )
          .returning({ driverId: driverProfiles.driverId })
        if (updated.length === 0) return false
        await tx.insert(auditLogs).values({
          actorId: userId,
          action: 'licence.resubmitted',
          targetTable: 'driver_profiles',
          targetId: previous.driverId,
          oldValue: {
            licenceNo: previous.licenceNo,
            jeepPermitNo: previous.jeepPermitNo,
            licenceStatus: previous.licenceStatus,
          },
          newValue: { ...details, licenceStatus: 'pending' },
        })
        return true
      })
    },
  }
}

export type DriversRepository = ReturnType<typeof createDriversRepository>

import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { driverProfiles, users } from '../../db/schema/index.ts'

/** Database queries about users. Services call these; nothing else touches the tables. */
export function createUsersRepository(db: Database) {
  return {
    async findById(userId: string) {
      const [user] = await db
        .select({
          userId: users.userId,
          role: users.role,
          fullName: users.fullName,
          email: users.email,
          phone: users.phone,
        })
        .from(users)
        .where(eq(users.userId, userId))
      return user ?? null
    },

    async findDriverProfile(userId: string) {
      const [profile] = await db
        .select({
          driverId: driverProfiles.driverId,
          licenceNo: driverProfiles.licenceNo,
          jeepPermitNo: driverProfiles.jeepPermitNo,
          licenceStatus: driverProfiles.licenceStatus,
          statusReason: driverProfiles.statusReason,
        })
        .from(driverProfiles)
        .where(eq(driverProfiles.userId, userId))
      return profile ?? null
    },
  }
}

export type UsersRepository = ReturnType<typeof createUsersRepository>

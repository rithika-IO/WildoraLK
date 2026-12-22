import type { AuthUser } from '@wildoralk/shared'
import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { auditLogs, users } from '../../db/schema/index.ts'

const authUserColumns = {
  userId: users.userId,
  role: users.role,
  fullName: users.fullName,
  email: users.email,
  phone: users.phone,
}

/** Database access for email + password accounts (visitors and admins). */
export function createAccountsRepository(db: Database) {
  return {
    /** The user AND their password hash. Only the password service may see the hash. */
    async findByEmail(
      email: string,
    ): Promise<{ user: AuthUser; passwordHash: string | null } | null> {
      const [row] = await db
        .select({ ...authUserColumns, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.email, email))
      if (!row) return null
      const { passwordHash, ...user } = row
      return { user, passwordHash }
    },

    async create(account: {
      role: 'visitor' | 'admin'
      fullName: string
      email: string
      passwordHash: string
    }): Promise<AuthUser> {
      const [user] = await db.insert(users).values(account).returning(authUserColumns)
      if (!user) throw new Error('Insert into users returned no row')
      return user
    },

    /** Audit entries are only ever inserted, never changed (see schema/audit.ts). */
    async audit(entry: { actorId: string | null; action: string; targetId: string }) {
      await db.insert(auditLogs).values({ ...entry, targetTable: 'users' })
    },
  }
}

export type AccountsRepository = ReturnType<typeof createAccountsRepository>

import { and, count, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { loginCodes } from '../../db/schema/index.ts'

export interface StoredCode {
  codeId: string
  codeHash: string
  expiresAt: Date
  attempts: number
  consumedAt: Date | null
  createdAt: Date
}

/** Database access for one-time sign-in codes. Only hashes are stored. */
export function createLoginCodesRepository(db: Database) {
  return {
    async insert(row: { phone: string; codeHash: string; expiresAt: Date; createdAt: Date }) {
      await db.insert(loginCodes).values(row)
    },

    /** Only the newest code for a number counts; asking for a new code retires older ones. */
    async findLatest(phone: string): Promise<StoredCode | null> {
      const [row] = await db
        .select({
          codeId: loginCodes.codeId,
          codeHash: loginCodes.codeHash,
          expiresAt: loginCodes.expiresAt,
          attempts: loginCodes.attempts,
          consumedAt: loginCodes.consumedAt,
          createdAt: loginCodes.createdAt,
        })
        .from(loginCodes)
        .where(eq(loginCodes.phone, phone))
        .orderBy(desc(loginCodes.createdAt))
        .limit(1)
      return row ?? null
    },

    async countSince(phone: string, since: Date): Promise<number> {
      const [row] = await db
        .select({ value: count() })
        .from(loginCodes)
        .where(and(eq(loginCodes.phone, phone), gte(loginCodes.createdAt, since)))
      return row?.value ?? 0
    },

    /**
     * Adds one wrong guess in a single UPDATE, so two guesses sent at the same moment cannot
     * both read "4 attempts" and both get a try. Returns the new count, or null if the code
     * was already locked or used.
     */
    async recordWrongAttempt(codeId: string, maxAttempts: number): Promise<number | null> {
      const [row] = await db
        .update(loginCodes)
        .set({ attempts: sql`${loginCodes.attempts} + 1` })
        .where(
          and(
            eq(loginCodes.codeId, codeId),
            isNull(loginCodes.consumedAt),
            lt(loginCodes.attempts, maxAttempts),
          ),
        )
        .returning({ attempts: loginCodes.attempts })
      return row?.attempts ?? null
    },

    /** Marks the code used. Only one request can win: the WHERE needs consumed_at to be null. */
    async consume(codeId: string, at: Date, maxAttempts: number): Promise<boolean> {
      const rows = await db
        .update(loginCodes)
        .set({ consumedAt: at })
        .where(
          and(
            eq(loginCodes.codeId, codeId),
            isNull(loginCodes.consumedAt),
            lt(loginCodes.attempts, maxAttempts),
          ),
        )
        .returning({ codeId: loginCodes.codeId })
      return rows.length === 1
    },
  }
}

export type LoginCodesRepository = ReturnType<typeof createLoginCodesRepository>

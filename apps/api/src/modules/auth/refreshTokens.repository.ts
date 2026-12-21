import { and, eq, isNull, TransactionRollbackError } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { refreshTokens } from '../../db/schema/index.ts'

export function createRefreshTokensRepository(db: Database) {
  return {
    async insert(row: { userId: string; tokenHash: string; expiresAt: Date }) {
      const [created] = await db
        .insert(refreshTokens)
        .values(row)
        .returning({ tokenId: refreshTokens.tokenId })
      if (!created) throw new Error('Refresh token insert returned no row')
      return created
    },

    async findByHash(tokenHash: string) {
      const [row] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
      return row ?? null
    },

    /**
     * Revokes the old token and records its replacement in ONE statement that only succeeds if
     * the token is still active. Two simultaneous refreshes with the same token cannot both win.
     */
    async rotate(
      oldTokenId: string,
      newRow: { userId: string; tokenHash: string; expiresAt: Date },
    ): Promise<{ tokenId: string } | null> {
      try {
        return await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(refreshTokens)
            .values(newRow)
            .returning({ tokenId: refreshTokens.tokenId })
          if (!created) throw new Error('Refresh token insert returned no row')
          const revoked = await tx
            .update(refreshTokens)
            .set({ revokedAt: new Date(), replacedBy: created.tokenId })
            .where(and(eq(refreshTokens.tokenId, oldTokenId), isNull(refreshTokens.revokedAt)))
            .returning({ tokenId: refreshTokens.tokenId })
          if (revoked.length === 0) tx.rollback() // someone else rotated it first
          return created
        })
      } catch (error) {
        if (error instanceof TransactionRollbackError) return null
        throw error
      }
    },

    async revoke(tokenId: string) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.tokenId, tokenId), isNull(refreshTokens.revokedAt)))
    },

    async revokeAllForUser(userId: string) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))
    },
  }
}

export type RefreshTokensRepository = ReturnType<typeof createRefreshTokensRepository>

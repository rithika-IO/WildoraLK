import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { users } from './access.ts'

// M1: sign-in data. Only HASHES of codes and tokens are stored: if the database leaked,
// nobody could use what is in these tables to sign in.

/** One-time sign-in codes for drivers (US01 criterion 3): 6 digits, valid for 5 minutes. */
export const loginCodes = pgTable(
  'login_codes',
  {
    codeId: uuid('code_id').primaryKey().defaultRandom(),
    phone: varchar('phone', { length: 20 }).notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: smallint('attempts').notNull().default(0), // wrong guesses so far
    consumedAt: timestamp('consumed_at', { withTimezone: true }), // set once used
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // "Latest code for this phone" is the only query, so index exactly that.
    index('login_codes_phone_created_idx').on(t.phone, t.createdAt.desc()),
    check('login_codes_attempts_range', sql`${t.attempts} BETWEEN 0 AND 10`),
  ],
)

/**
 * Long-lived refresh tokens (30 days). Rotated on every use: the old row is revoked and points
 * to its replacement. Presenting a revoked token again means it was stolen, so every token of
 * that user is revoked (reuse detection).
 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    tokenId: uuid('token_id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.userId, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    replacedBy: uuid('replaced_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('refresh_tokens_user_id_idx').on(t.userId)],
)

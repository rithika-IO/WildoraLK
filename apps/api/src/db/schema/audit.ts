import { bigint, index, jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
import { users } from './access.ts'

// Every admin decision (licence approval, rule change, appeal decision) is written here.
// Rows are only ever inserted, never updated, so the history cannot be quietly rewritten.
export const auditLogs = pgTable(
  'audit_logs',
  {
    logId: bigint('log_id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: uuid('actor_id').references(() => users.userId, { onDelete: 'set null' }), // null = system
    action: varchar('action', { length: 60 }).notNull(), // e.g. "licence.approved"
    targetTable: varchar('target_table', { length: 60 }).notNull(),
    targetId: uuid('target_id'),
    oldValue: jsonb('old_value'),
    newValue: jsonb('new_value'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_logs_actor_id_idx').on(t.actorId),
    index('audit_logs_target_idx').on(t.targetTable, t.targetId),
  ],
)

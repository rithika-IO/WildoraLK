import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import type pg from 'pg'
import * as schema from './schema/index.ts'

/** The typed Drizzle database object that repositories use for queries. */
export type Database = NodePgDatabase<typeof schema>

/** Wraps the shared connection pool; Drizzle does not open connections of its own. */
export function createDb(pool: pg.Pool): Database {
  return drizzle(pool, { schema })
}

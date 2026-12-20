import pg from 'pg'

/**
 * The smallest database interface the rest of the code needs: "run SQL, get rows back".
 * Services depend on this instead of on pg.Pool directly, so tests can pass a fake.
 */
export interface Queryable {
  query<Row extends Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Row[] }>
}

/**
 * A connection pool keeps a few database connections open and reuses them, because
 * opening a new connection for every request is slow.
 */
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({
    connectionString,
    max: 10, // at most 10 open connections
    idleTimeoutMillis: 30_000, // close connections unused for 30 s
    connectionTimeoutMillis: 5_000, // fail fast if the database cannot be reached
  })
}

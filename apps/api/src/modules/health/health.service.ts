import type { Logger } from 'pino'
import type { Queryable } from '../../db/pool.ts'

export interface HealthReport {
  status: 'ok' | 'degraded'
  database: 'up' | 'down'
  postgis: string | null
  uptimeSeconds: number
}

export interface HealthServiceDeps {
  db: Queryable
  logger: Logger
}

/** Business logic for the health check: is the database reachable, and is PostGIS installed? */
export function createHealthService({ db, logger }: HealthServiceDeps) {
  return {
    async check(): Promise<HealthReport> {
      const uptimeSeconds = Math.round(process.uptime())
      try {
        const result = await db.query<{ postgis: string }>(
          'SELECT postgis_lib_version() AS postgis',
        )
        return {
          status: 'ok',
          database: 'up',
          postgis: result.rows[0]?.postgis ?? null,
          uptimeSeconds,
        }
      } catch (error) {
        // Full detail goes to the server log; the client only learns that the database is down.
        logger.error({ err: error }, 'Database health check failed')
        return { status: 'degraded', database: 'down', postgis: null, uptimeSeconds }
      }
    },
  }
}

export type HealthService = ReturnType<typeof createHealthService>

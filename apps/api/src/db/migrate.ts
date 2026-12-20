import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { loadEnv } from '../config/env.ts'
import { createDb } from './client.ts'
import { createPool } from './pool.ts'

/**
 * Applies every migration in apps/api/drizzle that has not run yet, in order. Drizzle records
 * applied migrations in the drizzle.__drizzle_migrations table, so running this twice is safe.
 * The same script runs locally (npm run db:migrate) and on Railway before each deploy.
 */
const env = loadEnv()
const pool = createPool(env.DATABASE_URL)

try {
  await migrate(createDb(pool), {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  })
  console.log('Migrations applied')
} catch (error) {
  console.error('Migration failed:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}

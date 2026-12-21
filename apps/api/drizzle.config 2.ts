import { defineConfig } from 'drizzle-kit'

// drizzle-kit runs from apps/api, so the repo-root .env is two folders up.
// Only `db:studio` needs DATABASE_URL; generating migrations works without a database.
try {
  process.loadEnvFile('../../.env')
} catch {
  // No .env file: fine for CI, which sets variables directly.
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle', // generated SQL migrations, committed to git and reviewed in PRs
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  extensionsFilters: ['postgis'], // ignore PostGIS's own internal tables
  strict: true,
  verbose: true,
})

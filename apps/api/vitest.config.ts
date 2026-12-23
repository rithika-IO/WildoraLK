import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Two kinds of tests:
    // - unit: fast, no database (fakes are passed in). Run on every save and in the Quality job.
    // - integration: real PostgreSQL + PostGIS. Need `npm run db:up`; run in the Database job.
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['test/**/*.test.ts'], exclude: ['test/integration/**'] },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          setupFiles: ['test/integration/setup.ts'],
          fileParallelism: false, // tests share one database, so run files one at a time
        },
      },
    ],
    coverage: {
      provider: 'v8', // uses Node's built-in coverage tracking, no code instrumentation needed
      reporter: ['text', 'lcov'], // text for the terminal, lcov for SonarQube Cloud
      include: ['src/**/*.ts'],
      // Entry-point scripts are exercised by the CI database job, not by unit tests.
      // Schema files are declarations; the database job proves them by running the migrations.
      exclude: ['src/server.ts', 'src/db/migrate.ts', 'src/db/seed/**', 'src/db/schema/**'],
    },
  },
})

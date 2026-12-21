import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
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

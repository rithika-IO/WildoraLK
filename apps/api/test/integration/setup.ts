// Integration tests talk to the real local database. Load the repo's .env (DATABASE_URL etc.)
// when it exists; in CI the variables are set by the workflow instead.
try {
  process.loadEnvFile(new URL('../../../../.env', import.meta.url))
} catch {
  // no .env file: fine in CI
}
process.env.JWT_SECRET ??= 'integration-test-secret-at-least-32-characters'

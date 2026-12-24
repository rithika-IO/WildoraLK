import { defineConfig } from 'vitest/config'

// Tests the logic that does not need a phone. SQLite code runs on Node's built-in SQLite.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: { provider: 'v8', reporter: ['text', 'lcov'], include: ['src/lib/**/*.ts'] },
  },
})

// Root ESLint config for shared packages and future Node apps.
// ESLint uses the config file closest to each linted file, so apps/landing keeps its own
// eslint.config.js (with the React rules) and this file covers everything else.
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['**/dist', '**/node_modules', '**/coverage', 'apps/landing']),
  {
    files: ['**/*.{ts,tsx,js}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      // Allow intentionally unused arguments when they start with an underscore, e.g. (_req, res).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
])

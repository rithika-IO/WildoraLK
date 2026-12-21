import { z } from 'zod'

/**
 * Every setting the API reads from environment variables, with its type and default.
 * Validating at startup means a missing or mistyped variable stops the API immediately
 * with a clear message, instead of failing later in a confusing way.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
  // Comma-separated list of web origins allowed to call the API from a browser.
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Signs access tokens. At least 32 random characters; generate one with:
  // node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  // How many proxies sit in front of the API (Railway: 1). Needed so rate limits see each
  // user's real IP address instead of the proxy's. 0 = no proxy (local development).
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
})

export type Env = z.infer<typeof envSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

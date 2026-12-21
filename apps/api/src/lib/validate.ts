import type { z } from 'zod'
import { AppError } from './errors.ts'

/**
 * Checks untrusted input (body, query, params) against a Zod schema. On failure it throws a
 * 400 listing every invalid field, so the app can highlight them.
 */
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const fields = result.error.issues.map((issue) => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }))
  throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', fields)
}

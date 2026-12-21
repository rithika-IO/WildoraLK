/**
 * Finds which UNIQUE constraint a failed insert broke, or null if it was another error.
 *
 * PostgreSQL reports a duplicate with error code 23505 and the constraint's name. Drizzle wraps
 * the driver's error, so we look at the error itself and at its `cause`.
 */
export function uniqueViolation(error: unknown): string | null {
  for (const candidate of [error, (error as { cause?: unknown } | null)?.cause]) {
    const pgError = candidate as { code?: unknown; constraint?: unknown } | null | undefined
    if (pgError?.code === '23505' && typeof pgError.constraint === 'string') {
      return pgError.constraint
    }
  }
  return null
}

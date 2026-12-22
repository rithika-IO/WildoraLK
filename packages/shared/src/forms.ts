import { ApiError } from './api/client.ts'

/** Error messages for a form, keyed by field name ("email", "phone", ...). */
export type FieldErrors = Partial<Record<string, string>>

/**
 * fetch throws a TypeError when there is no connection at all (no signal, server down).
 * Apps say so plainly instead of showing a technical message.
 */
export function isOffline(error: unknown): boolean {
  return error instanceof TypeError
}

/** One message per field (the first problem), from a Zod safeParse failure. */
export function fieldErrorsFromZod(error: {
  issues: { path: PropertyKey[]; message: string }[]
}): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    errors[issue.path.map(String).join('.')] ??= issue.message
  }
  return errors
}

/** The same, from the API's 400 VALIDATION_FAILED answer. */
export function fieldErrorsFromApi(error: ApiError): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of error.fields) errors[field.path] ??= field.message
  return errors
}

/** A sentence for the banner above a form. */
export function messageFor(
  error: unknown,
  offlineMessage = 'Cannot reach WildoraLK right now. Check your connection and try again.',
): string {
  if (isOffline(error)) return offlineMessage
  if (error instanceof ApiError) return error.message
  return 'Something went wrong. Please try again.'
}

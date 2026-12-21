import { ApiError } from '@wildoralk/shared'

export type FieldErrors = Partial<Record<string, string>>

/**
 * fetch throws a TypeError ("Network request failed") when there is no connection at all.
 * In Yala that is normal, so we say so plainly instead of showing a technical error.
 */
export function isOffline(error: unknown): boolean {
  return error instanceof TypeError
}

/** One message per field (the first problem), keyed by the field name. */
export function fieldErrorsFromZod(error: {
  issues: { path: PropertyKey[]; message: string }[]
}): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.')
    errors[key] ??= issue.message
  }
  return errors
}

export function fieldErrorsFromApi(error: ApiError): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of error.fields) errors[field.path] ??= field.message
  return errors
}

/** A sentence for the banner at the top of a form. */
export function messageFor(error: unknown): string {
  if (isOffline(error)) {
    return 'No signal right now. Your details are kept here; try again when you are back in coverage.'
  }
  if (error instanceof ApiError) return error.message
  return 'Something went wrong. Please try again.'
}

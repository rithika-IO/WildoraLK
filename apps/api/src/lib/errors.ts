import type { ErrorCode } from '@wildoralk/shared'

/**
 * An error that is safe to show to the client. Services throw these for expected problems
 * ("session full", "licence not approved"); the error handler turns them into JSON with the
 * right status code. Anything else that is thrown becomes a generic 500.
 */
export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly fields: { path: string; message: string }[] | undefined

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    fields?: { path: string; message: string }[],
  ) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export const unauthenticated = (message = 'Please sign in again.') =>
  new AppError(401, 'UNAUTHENTICATED', message)

export const forbidden = (message = 'You do not have permission to do this.') =>
  new AppError(403, 'FORBIDDEN', message)

export const notFound = (message = 'Not found.') => new AppError(404, 'NOT_FOUND', message)

export const conflict = (message: string) => new AppError(409, 'CONFLICT', message)

export const rateLimited = (
  message = 'Too many attempts. Please wait a few minutes and try again.',
) => new AppError(429, 'RATE_LIMITED', message)

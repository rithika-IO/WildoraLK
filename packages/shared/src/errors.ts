/**
 * Machine-readable error codes. Every API error carries one, so apps decide what to show
 * from the code (stable) instead of from the message text (which may change).
 */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'LICENCE_NOT_APPROVED',
  'NOT_FOUND',
  'CONFLICT',
  'LICENCE_TAKEN',
  'PHONE_TAKEN',
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'CODE_INVALID',
  'CODE_EXPIRED',
  'SESSION_FULL',
  'SESSION_CLOSED',
  'ALREADY_BOOKED',
  'RATE_LIMITED',
  'INTERNAL',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

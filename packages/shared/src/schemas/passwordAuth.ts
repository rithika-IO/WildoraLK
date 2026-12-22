import { z } from 'zod'
import { fullNameSchema } from './driverAuth.ts'

// M1 task: visitors and admins sign in with email + password (drivers use phone + SMS code).

/**
 * NIST SP 800-63B Rev. 4 (2025): a password that is the ONLY sign-in factor must be at least
 * 15 characters, at least 64 must be allowed, and there must be no "one capital, one symbol"
 * rules. Long and memorable ("tea at the yala gate at six") beats short and complex.
 */
export const PASSWORD_MIN_LENGTH = 15
export const PASSWORD_MAX_LENGTH = 128

/** Counts what a person sees as characters (an emoji is one), as NIST asks, not UTF-16 units. */
const characterCount = (value: string) => [...value].length

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase() // the database only accepts lowercase, so "Ana@X.com" and "ana@x.com" are one
  .pipe(z.email('Enter a valid email address.').max(254, 'That email address is too long.'))

/** For NEW passwords (sign-up, admin creation). Spaces are allowed and never trimmed. */
export const newPasswordSchema = z
  .string()
  .refine((value) => characterCount(value) >= PASSWORD_MIN_LENGTH, {
    message: `Use at least ${PASSWORD_MIN_LENGTH} characters. A short sentence works well.`,
  })
  .refine((value) => characterCount(value) <= PASSWORD_MAX_LENGTH, {
    message: `Use at most ${PASSWORD_MAX_LENGTH} characters.`,
  })

/** POST /api/v1/auth/visitor/register (V-01) */
export const visitorRegisterRequestSchema = z
  .object({ fullName: fullNameSchema, email: emailSchema, password: newPasswordSchema })
  .meta({ id: 'VisitorRegisterRequest' })

export type VisitorRegisterRequest = z.input<typeof visitorRegisterRequestSchema>

/**
 * POST /api/v1/auth/visitor/login and /api/v1/auth/admin/login (V-02, admin sign-in).
 * Login does not re-check the length rule, so a change to the rule never locks anyone out.
 */
export const passwordLoginRequestSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(1, 'Enter your password.')
      .max(PASSWORD_MAX_LENGTH * 4), // a sanity cap: hashing megabytes of text would be a DoS
  })
  .meta({ id: 'PasswordLoginRequest' })

export type PasswordLoginRequest = z.input<typeof passwordLoginRequestSchema>

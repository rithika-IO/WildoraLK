import { z } from 'zod'
import { normaliseSriLankanMobile } from '../phone.ts'
import { LICENCE_STATUSES } from '../statuses.ts'

// US01: driver sign-up and sign-in with phone + one-time code. The same schemas validate the
// form in the driver app and the request in the API, so both always agree on what is valid.

/** Accepts any common way of typing a Sri Lankan mobile; outputs "+947XXXXXXXX". */
export const sriLankanMobileSchema = z
  .string()
  .trim()
  .min(1, 'Enter your mobile number.')
  .transform((value, ctx) => {
    const normalised = normaliseSriLankanMobile(value)
    if (!normalised) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter a Sri Lankan mobile number, for example 077 123 4567.',
      })
      return z.NEVER
    }
    return normalised
  })
  .meta({ description: 'Sri Lankan mobile, any common format. Stored as +947XXXXXXXX.' })

/**
 * DWC licence and jeep permit numbers. We do not know an official format, so we only allow
 * letters, digits, "/" and "-", and store them uppercase without spaces. That way
 * "dl 1234" and "DL1234" cannot be registered as two different licences.
 */
export function documentNumber(label: string, maxLength = 40) {
  return z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .transform((value) => value.replaceAll(/\s+/g, '').toUpperCase())
    .pipe(
      z
        .string()
        .min(4, `The ${label} looks too short.`)
        .max(maxLength, `The ${label} looks too long.`)
        .regex(/^[A-Z0-9/-]+$/, `Use only letters, numbers, "/" and "-" in the ${label}.`),
    )
}

export const licenceNoSchema = documentNumber('DWC licence number')
export const jeepPermitNoSchema = documentNumber('jeep permit number')

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Enter your full name.')
  .max(120, 'Your name is too long (120 characters at most).')

/** POST /api/v1/auth/driver/register (screen D-01). No password: drivers sign in by SMS code. */
export const driverRegisterRequestSchema = z
  .object({
    fullName: fullNameSchema,
    phone: sriLankanMobileSchema,
    licenceNo: licenceNoSchema,
    jeepPermitNo: jeepPermitNoSchema,
  })
  .meta({ id: 'DriverRegisterRequest' })

export type DriverRegisterRequest = z.input<typeof driverRegisterRequestSchema>

/** POST /api/v1/auth/driver/request-code (screen D-02). */
export const driverCodeRequestSchema = z
  .object({ phone: sriLankanMobileSchema })
  .meta({ id: 'DriverCodeRequest' })

/** POST /api/v1/auth/driver/verify-code (screen D-02b). */
export const driverCodeVerifySchema = z
  .object({
    phone: sriLankanMobileSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter the 6-digit code.'),
  })
  .meta({ id: 'DriverCodeVerify' })

/**
 * Answer to register and request-code. It looks the same whether or not the number has an
 * account, so nobody can use this endpoint to find out which numbers are registered.
 */
export const codeSentResponseSchema = z
  .object({
    phone: z.string(),
    /** When the "Resend code" button may be used again. */
    resendAvailableAt: z.iso.datetime(),
    /** How long a code stays valid, in seconds. */
    codeTtlSeconds: z.number().int(),
  })
  .meta({ id: 'CodeSentResponse' })

export type CodeSentResponse = z.infer<typeof codeSentResponseSchema>

/** PUT /api/v1/drivers/me/licence: fix the details while pending, or after a rejection. */
export const licenceResubmitRequestSchema = z
  .object({ licenceNo: licenceNoSchema, jeepPermitNo: jeepPermitNoSchema })
  .meta({ id: 'LicenceResubmitRequest' })

export type LicenceResubmitRequest = z.input<typeof licenceResubmitRequestSchema>

/** The driver part of GET /me, also returned after a resubmission. */
export const driverSummarySchema = z
  .object({
    driverId: z.uuid(),
    licenceNo: z.string(),
    jeepPermitNo: z.string().nullable(),
    licenceStatus: z.enum(LICENCE_STATUSES),
    statusReason: z.string().nullable(),
    // For the profile screen (D-04). The first three are null until an admin approves.
    licenceExpiry: z.iso.date().nullable(),
    jeepRegNo: z.string().nullable(),
    /** null also for an independent driver. */
    operatorName: z.string().nullable(),
    /** 0 to 100. Everybody starts at 100; M3's conduct scoring lowers it (US21). */
    conductScore: z.number().min(0).max(100),
  })
  .meta({ id: 'DriverSummary' })

export type DriverSummary = z.infer<typeof driverSummarySchema>

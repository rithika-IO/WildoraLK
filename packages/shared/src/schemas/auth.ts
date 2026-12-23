import { z } from 'zod'
import { USER_ROLES } from '../roles.ts'
import { LICENCE_STATUSES } from '../statuses.ts'

/** The signed-in user, as the apps see it. Never includes password hashes or tokens. */
export const authUserSchema = z
  .object({
    userId: z.uuid(),
    role: z.enum(USER_ROLES),
    fullName: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
  })
  .meta({ id: 'AuthUser' })

export type AuthUser = z.infer<typeof authUserSchema>

/**
 * Returned by every login and by refresh. The access token goes in the
 * `Authorization: Bearer <token>` header. `refreshToken` is only in the body for the driver
 * app; web apps receive it as an httpOnly cookie that JavaScript cannot read.
 */
export const authSessionSchema = z
  .object({
    accessToken: z.string(),
    accessTokenExpiresAt: z.iso.datetime(),
    refreshToken: z.string().optional(),
    user: authUserSchema,
  })
  .meta({ id: 'AuthSession' })

export type AuthSession = z.infer<typeof authSessionSchema>

/** Mobile clients send the refresh token in the body; web clients rely on the cookie. */
export const refreshRequestSchema = z
  .object({ refreshToken: z.string().min(20).max(200).optional() })
  .meta({ id: 'RefreshRequest' })

/** GET /api/v1/me: the user plus, for drivers, their licence status (US01 criterion 2). */
export const meResponseSchema = z
  .object({
    user: authUserSchema,
    driver: z
      .object({
        driverId: z.uuid(),
        licenceStatus: z.enum(LICENCE_STATUSES),
        statusReason: z.string().nullable(),
      })
      .nullable(),
  })
  .meta({ id: 'MeResponse' })

export type MeResponse = z.infer<typeof meResponseSchema>

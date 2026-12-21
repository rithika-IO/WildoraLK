import {
  driverCodeRequestSchema,
  driverCodeVerifySchema,
  driverRegisterRequestSchema,
  licenceResubmitRequestSchema,
} from '@wildoralk/shared'
import type { Request, Response } from 'express'
import { validate } from '../../lib/validate.ts'
import { currentUser } from '../../middleware/authenticate.ts'
import type { DriverAuthService } from './driverAuth.service.ts'

/**
 * Controllers only translate HTTP to service calls and back: validate the body, call the
 * service, choose the status code. All rules live in the service, where they are unit-tested.
 */
export function createDriverAuthController(service: DriverAuthService) {
  return {
    /** POST /api/v1/auth/driver/register -> 201 */
    async register(req: Request, res: Response): Promise<void> {
      const body = validate(driverRegisterRequestSchema, req.body)
      res.status(201).json(await service.register(body))
    },

    /** POST /api/v1/auth/driver/request-code -> 202 (accepted; an SMS may follow) */
    async requestCode(req: Request, res: Response): Promise<void> {
      const { phone } = validate(driverCodeRequestSchema, req.body)
      res.status(202).json(await service.requestCode(phone))
    },

    /**
     * POST /api/v1/auth/driver/verify-code -> 200 with a session.
     * Drivers only use the mobile app, which stores the refresh token in the phone's secure
     * storage, so it is always returned in the body (never as a cookie).
     */
    async verifyCode(req: Request, res: Response): Promise<void> {
      const { phone, code } = validate(driverCodeVerifySchema, req.body)
      const issued = await service.verifyCode(phone, code)
      res.json({ ...issued.session, refreshToken: issued.refreshToken })
    },

    /** PUT /api/v1/drivers/me/licence -> 200 with the updated /me */
    async resubmitLicence(req: Request, res: Response): Promise<void> {
      const body = validate(licenceResubmitRequestSchema, req.body)
      res.json(await service.resubmitLicence(currentUser(req).userId, body))
    },
  }
}

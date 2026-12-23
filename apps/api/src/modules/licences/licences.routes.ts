import {
  licenceDecisionSchema,
  licenceQueueQuerySchema,
  registerJeepRequestSchema,
} from '@wildoralk/shared'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { notFound } from '../../lib/errors.ts'
import { validate } from '../../lib/validate.ts'
import { currentUser, requireAuth, requireRole } from '../../middleware/authenticate.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import type { LicencesService } from './licences.service.ts'

export interface LicencesRoutesDeps {
  licencesService: LicencesService
  accessTokens: AccessTokens
}

/** A malformed id cannot belong to any driver, so it is a 404 and never reaches the database. */
function driverIdParam(req: Request): string {
  const id = z.uuid().safeParse(req.params.driverId)
  if (!id.success) throw notFound('Driver not found.')
  return id.data
}

/** Mounted at /api/v1/admin. US02. */
export function createLicencesRouter({ licencesService, accessTokens }: LicencesRoutesDeps) {
  const router = Router()
  // One guard for the whole router: a route added below cannot forget it.
  router.use(requireAuth(accessTokens), requireRole('admin'))

  router.get('/licence-requests', async (req, res) => {
    res.json(await licencesService.queue(validate(licenceQueueQuerySchema, req.query)))
  })
  router.get('/licence-requests/:driverId', async (req, res) => {
    res.json(await licencesService.detail(driverIdParam(req)))
  })
  router.patch('/licence-requests/:driverId', async (req, res) => {
    const driverId = driverIdParam(req)
    const decision = validate(licenceDecisionSchema, req.body)
    res.json(await licencesService.decide(currentUser(req).userId, driverId, decision))
  })
  router.get('/operators', async (_req, res) => {
    res.json(await licencesService.listOperators())
  })
  router.post('/vehicles', async (req, res) => {
    const jeep = validate(registerJeepRequestSchema, req.body)
    res.status(201).json(await licencesService.registerJeep(currentUser(req).userId, jeep))
  })
  return router
}

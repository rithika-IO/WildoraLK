import type { LicenceStatus } from '@wildoralk/shared'
import compression from 'compression'
import { Router } from 'express'
import { currentUser, requireApprovedDriver, requireAuth } from '../../middleware/authenticate.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import type { ParkPackService } from './parkPack.service.ts'

export interface ParkPackRoutesDeps {
  parkPackService: ParkPackService
  accessTokens: AccessTokens
  findLicenceStatus: (userId: string) => Promise<LicenceStatus | null>
}

/** Mounted at /api/v1/park-pack. US08: approved drivers only. */
export function createParkPackRouter(deps: ParkPackRoutesDeps) {
  const { parkPackService, accessTokens, findLicenceStatus } = deps
  const router = Router()
  router.use(requireAuth(accessTokens), requireApprovedDriver(findLicenceStatus))

  router.get('/version', async (_req, res) => {
    res.json(await parkPackService.version())
  })
  // Coordinates compress very well, and signal at the gate can be weak. Only this route is
  // compressed: the other answers are small, and some carry tokens (see the BREACH attack).
  router.get('/', compression(), async (req, res) => {
    res.json(await parkPackService.download(currentUser(req).userId))
  })
  return router
}

import { updateRulesRequestSchema } from '@wildoralk/shared'
import { Router } from 'express'
import { validate } from '../../lib/validate.ts'
import { currentUser, requireAuth, requireRole } from '../../middleware/authenticate.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import type { RulesService } from './rules.service.ts'

export interface RulesRoutesDeps {
  rulesService: RulesService
  accessTokens: AccessTokens
}

/** Mounted at /api/v1/admin/rules. US18: admins only. */
export function createRulesRouter({ rulesService, accessTokens }: RulesRoutesDeps) {
  const router = Router()
  router.use(requireAuth(accessTokens), requireRole('admin'))
  router.get('/', async (_req, res) => {
    res.json(await rulesService.get())
  })
  router.put('/', async (req, res) => {
    const body = validate(updateRulesRequestSchema, req.body)
    res.json(await rulesService.update(currentUser(req).userId, body))
  })
  return router
}

import { Router } from 'express'
import { createHealthController } from './health.controller.ts'
import { createHealthService, type HealthServiceDeps } from './health.service.ts'

/** Wires the module together: routes -> controller -> service. Mounted at /health in app.ts. */
export function createHealthRouter(deps: HealthServiceDeps): Router {
  const controller = createHealthController(createHealthService(deps))
  const router = Router()
  router.get('/', controller.getHealth)
  return router
}

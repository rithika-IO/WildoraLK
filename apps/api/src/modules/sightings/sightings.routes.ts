import { Router } from 'express'
import { createSightingsController } from './sightings.controller.ts'
import { createSightingsService, type SightingsServiceDeps } from './sightings.service.ts'

export function createSightingsRouter(deps: SightingsServiceDeps): Router {
  const controller = createSightingsController(createSightingsService(deps))
  const router = Router()

  router.get('/', controller.list)
  router.post('/', controller.create)
  router.post('/:id/join', controller.joinQueue)
  router.post('/:id/leave', controller.leaveQueue)
  router.post('/:id/close', controller.close)

  return router
}

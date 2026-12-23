import { sessionsQuerySchema } from '@wildoralk/shared'
import { Router } from 'express'
import { idParam, validate } from '../../lib/validate.ts'
import { currentUser, requireApprovedDriver, requireAuth } from '../../middleware/authenticate.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import type { SessionsService } from './sessions.service.ts'

export interface SessionsRoutesDeps {
  sessionsService: SessionsService
  accessTokens: AccessTokens
}

/** Mounted at /api/v1. US03: only approved drivers get past the guards. */
export function createSessionsRouter({ sessionsService, accessTokens }: SessionsRoutesDeps) {
  const approvedDriver = [
    requireAuth(accessTokens),
    requireApprovedDriver(sessionsService.findLicenceStatus),
  ]
  const router = Router()

  router.get('/sessions', ...approvedDriver, async (req, res) => {
    const { date } = validate(sessionsQuerySchema, req.query)
    res.json(await sessionsService.listForDate(currentUser(req).userId, date))
  })
  router.post('/sessions/:sessionId/bookings', ...approvedDriver, async (req, res) => {
    const sessionId = idParam(req, 'sessionId', 'Session not found.')
    res.status(201).json(await sessionsService.book(currentUser(req).userId, sessionId))
  })
  router.get('/drivers/me/bookings', ...approvedDriver, async (req, res) => {
    res.json(await sessionsService.listMine(currentUser(req).userId))
  })
  router.delete('/drivers/me/bookings/:bookingId', ...approvedDriver, async (req, res) => {
    const bookingId = idParam(req, 'bookingId', 'Booking not found.')
    await sessionsService.cancel(currentUser(req).userId, bookingId)
    res.status(204).end()
  })
  return router
}

import type { NextFunction, Request, Response } from 'express'
import type { createSightingsService } from './sightings.service.ts'

type SightingsService = ReturnType<typeof createSightingsService>

export function createSightingsController(service: SightingsService) {
  return {
    async list(req: Request, res: Response, next: NextFunction) {
      try {
        const zone = typeof req.query.zone === 'string' ? req.query.zone : undefined
        const sightings = await service.listSightings(zone)
        res.status(200).json({ sightings })
      } catch (err) {
        next(err)
      }
    },

    async create(req: Request, res: Response, next: NextFunction) {
      try {
        const { sessionId, species, lat, lng, sensitive, mode, clientId, seenAt } = req.body ?? {}

        if (
          !sessionId ||
          typeof species !== 'string' ||
          typeof lat !== 'number' ||
          typeof lng !== 'number'
        ) {
          res.status(400).json({ error: 'sessionId, species, lat, and lng are required' })
          return
        }

        const result = await service.createSighting({
          sessionId,
          species,
          lat,
          lng,
          sensitive,
          mode,
          clientId,
          seenAt,
        })

        res.status(result.merged || result.deduplicated ? 200 : 201).json(result)
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode
        if (statusCode) {
          res.status(statusCode).json({ error: (err as Error).message })
          return
        }
        next(err)
      }
    },

    async joinQueue(req: Request, res: Response, next: NextFunction) {
      try {
        const sightingId = req.params.id
        const { sessionId } = req.body ?? {}

        if (!sightingId || typeof sightingId !== 'string') {
          res.status(400).json({ error: 'sighting id is required' })
          return
        }
        if (!sessionId || typeof sessionId !== 'string') {
          res.status(400).json({ error: 'sessionId is required' })
          return
        }

        const result = await service.joinSightingQueue({ sightingId, sessionId })
        res.status(result.alreadyJoined ? 200 : 201).json(result)
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode
        if (statusCode) {
          res.status(statusCode).json({ error: (err as Error).message })
          return
        }
        next(err)
      }
    },

    async leaveQueue(req: Request, res: Response, next: NextFunction) {
      try {
        const sightingId = req.params.id
        const { sessionId } = req.body ?? {}

        if (!sightingId || typeof sightingId !== 'string') {
          res.status(400).json({ error: 'sighting id is required' })
          return
        }
        if (!sessionId || typeof sessionId !== 'string') {
          res.status(400).json({ error: 'sessionId is required' })
          return
        }

        const result = await service.leaveSightingQueue({ sightingId, sessionId })
        res.status(200).json(result)
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode
        if (statusCode) {
          res.status(statusCode).json({ error: (err as Error).message })
          return
        }
        next(err)
      }
    },

    async close(req: Request, res: Response, next: NextFunction) {
      try {
        const sightingId = req.params.id
        if (!sightingId || typeof sightingId !== 'string') {
          res.status(400).json({ error: 'sighting id is required' })
          return
        }

        const result = await service.closeSighting(sightingId)
        res.status(200).json(result)
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode
        if (statusCode) {
          res.status(statusCode).json({ error: (err as Error).message })
          return
        }
        next(err)
      }
    },
  }
}

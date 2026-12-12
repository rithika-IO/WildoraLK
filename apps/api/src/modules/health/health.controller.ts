import type { Request, Response } from 'express'
import type { HealthService } from './health.service.ts'

/** Translates between HTTP and the service: no business logic lives here. */
export function createHealthController(service: HealthService) {
  return {
    async getHealth(_req: Request, res: Response): Promise<void> {
      const report = await service.check()
      // 503 Service Unavailable tells hosting platforms (e.g. Railway) the API is not healthy.
      res.status(report.status === 'ok' ? 200 : 503).json(report)
    },
  }
}

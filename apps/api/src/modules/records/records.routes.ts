import {
  createOperatorRequestSchema,
  recordsQuerySchema,
  updateDriverRequestSchema,
  updateOperatorRequestSchema,
  updateVehicleRequestSchema,
  type RecordsPage,
  type RecordsQuery,
} from '@wildoralk/shared'
import { Router } from 'express'
import type { z } from 'zod'
import { idParam, validate } from '../../lib/validate.ts'
import { currentUser, requireAuth, requireRole } from '../../middleware/authenticate.ts'
import type { AccessTokens } from '../auth/accessTokens.ts'
import type { RecordsService } from './records.service.ts'

export interface RecordsRoutesDeps {
  recordsService: RecordsService
  accessTokens: AccessTokens
}

/** Mounted at /api/v1/admin. US02: the driver, jeep and operator records. */
export function createRecordsRouter({ recordsService, accessTokens }: RecordsRoutesDeps) {
  const router = Router()
  router.use(requireAuth(accessTokens), requireRole('admin'))

  /** GET list, GET one and PUT one, for one kind of record. */
  function addRecordRoutes<Item, Edit>(
    path: string,
    label: string,
    editSchema: z.ZodType<Edit>,
    service: {
      list: (query: RecordsQuery) => Promise<RecordsPage<Item>>
      get: (id: string) => Promise<Item>
      update: (adminId: string, id: string, edit: Edit) => Promise<Item>
    },
  ) {
    router.get(path, async (req, res) => {
      res.json(await service.list(validate(recordsQuerySchema, req.query)))
    })
    router.get(`${path}/:id`, async (req, res) => {
      res.json(await service.get(idParam(req, 'id', `${label} not found.`)))
    })
    router.put(`${path}/:id`, async (req, res) => {
      const id = idParam(req, 'id', `${label} not found.`)
      const edit = validate(editSchema, req.body)
      res.json(await service.update(currentUser(req).userId, id, edit))
    })
  }

  addRecordRoutes('/drivers', 'Driver', updateDriverRequestSchema, recordsService.drivers)
  addRecordRoutes('/vehicles', 'Jeep', updateVehicleRequestSchema, recordsService.vehicles)
  addRecordRoutes('/operators', 'Operator', updateOperatorRequestSchema, recordsService.operators)

  router.post('/operators', async (req, res) => {
    const operator = validate(createOperatorRequestSchema, req.body)
    const created = await recordsService.operators.create(currentUser(req).userId, operator)
    res.status(201).json(created)
  })
  return router
}

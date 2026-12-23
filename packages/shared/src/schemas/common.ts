import { z } from 'zod'
import { ERROR_CODES } from '../errors.ts'

/** Every error the API sends has this shape (see apps/api/src/middleware/errorHandler.ts). */
export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum(ERROR_CODES).meta({ example: 'NOT_FOUND' }),
      message: z.string().meta({ example: 'Route not found: GET /nope' }),
      /** Field-level problems, only for VALIDATION_FAILED. */
      fields: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'Returned with every 4xx and 5xx status.' })

export type ErrorResponse = z.infer<typeof errorResponseSchema>

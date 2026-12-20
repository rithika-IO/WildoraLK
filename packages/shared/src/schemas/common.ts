import { z } from 'zod'

/** Every error the API sends has this shape (see apps/api/src/middleware/errorHandler.ts). */
export const errorResponseSchema = z
  .object({
    error: z.object({
      message: z.string().meta({ example: 'Route not found: GET /nope' }),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'Returned with every 4xx and 5xx status.' })

export type ErrorResponse = z.infer<typeof errorResponseSchema>

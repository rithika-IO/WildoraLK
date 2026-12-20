import { z } from 'zod'

/**
 * Response of GET /health. This one schema is used three ways:
 * the API's TypeScript type, the OpenAPI documentation, and the apps' runtime check
 * that the response really has this shape.
 */
export const healthReportSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    database: z.enum(['up', 'down']),
    postgis: z.string().nullable().meta({
      description: 'PostGIS version, or null when the database is down.',
      example: '3.6.4',
    }),
    uptimeSeconds: z.number().int().nonnegative(),
  })
  .meta({ id: 'HealthReport', description: 'Whether the API and its database are working.' })

export type HealthReport = z.infer<typeof healthReportSchema>

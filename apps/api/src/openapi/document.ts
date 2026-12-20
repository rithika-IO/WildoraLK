import { errorResponseSchema, healthReportSchema } from '@wildoralk/shared'
import { createDocument } from 'zod-openapi'

/**
 * The OpenAPI 3.1 description of the WildoraLK API, generated from the same Zod schemas the
 * API and apps use. When a module adds an endpoint, it adds its path here.
 */
export function createOpenApiDocument() {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'WildoraLK API',
      version: '0.1.0',
      description:
        'Core API for the WildoraLK driver app, visitor app and admin console. Feature endpoints live under /api/v1.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local development' }],
    tags: [{ name: 'System', description: 'Health and documentation' }],
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          operationId: 'getHealth',
          summary: 'Check the API and database',
          responses: {
            '200': {
              description: 'API and database are working.',
              content: { 'application/json': { schema: healthReportSchema } },
            },
            '503': {
              description: 'The API is running but cannot reach the database.',
              content: { 'application/json': { schema: healthReportSchema } },
            },
          },
        },
      },
    },
    components: {
      schemas: { ErrorResponse: errorResponseSchema },
    },
  })
}

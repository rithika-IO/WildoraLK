import {
  authSessionSchema,
  errorResponseSchema,
  healthReportSchema,
  meResponseSchema,
  refreshRequestSchema,
} from '@wildoralk/shared'
import { createDocument } from 'zod-openapi'

const json = <T>(schema: T) => ({ 'application/json': { schema } })
const errorResponse = (description: string) => ({ description, content: json(errorResponseSchema) })

/**
 * The OpenAPI 3.1 description of the WildoraLK API, generated from the same Zod schemas the
 * API and apps use. When a module adds an endpoint, it adds its path here.
 */
export function createOpenApiDocument() {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'WildoraLK API',
      version: '0.2.0',
      description:
        'Core API for the WildoraLK driver app, visitor app and admin console. Feature endpoints live under /api/v1. ' +
        'Send the access token as `Authorization: Bearer <token>`.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local development' }],
    tags: [
      { name: 'System', description: 'Health and documentation' },
      { name: 'Auth', description: 'Sessions, tokens and the signed-in user (M1)' },
    ],
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          operationId: 'getHealth',
          summary: 'Check the API and database',
          responses: {
            '200': {
              description: 'API and database are working.',
              content: json(healthReportSchema),
            },
            '503': {
              description: 'The API is running but cannot reach the database.',
              content: json(healthReportSchema),
            },
          },
        },
      },
      '/api/v1/auth/refresh': {
        post: {
          tags: ['Auth'],
          operationId: 'refreshSession',
          summary: 'Get a new access token (and a new refresh token)',
          description:
            'Web apps send no body: the refresh token comes from the httpOnly cookie and the new one is set as a cookie. ' +
            'The driver app sends `refreshToken` in the body and gets the new one in the body. Each refresh token works once.',
          requestBody: { content: json(refreshRequestSchema) },
          responses: {
            '200': { description: 'New session.', content: json(authSessionSchema) },
            '401': errorResponse('Missing, expired, revoked or reused refresh token.'),
          },
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Auth'],
          operationId: 'logout',
          summary: 'End this session (revokes the refresh token)',
          requestBody: { content: json(refreshRequestSchema) },
          responses: { '204': { description: 'Signed out.' } },
        },
      },
      '/api/v1/me': {
        get: {
          tags: ['Auth'],
          operationId: 'getMe',
          summary: 'The signed-in user, plus licence status for drivers',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'The signed-in user.', content: json(meResponseSchema) },
            '401': errorResponse('Missing or invalid access token.'),
          },
        },
      },
    },
    components: {
      schemas: { ErrorResponse: errorResponseSchema },
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  })
}

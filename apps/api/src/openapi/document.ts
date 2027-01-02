import { errorResponseSchema, healthReportSchema } from '@wildoralk/shared'
import { z } from 'zod'
import { createDocument } from 'zod-openapi'

const sightingLocationSchema = z.object({
  lat: z.number(),
  lng: z.number(),
})

const sightingSummarySchema = z.object({
  sightingId: z.string(),
  species: z.string(),
  zone: z.string(),
  cap: z.number().int(),
  viewMinutes: z.number().int(),
  sensitive: z.boolean(),
  status: z.string(),
  mode: z.string(),
  seenAt: z.string(),
  location: sightingLocationSchema,
  queueCount: z.number().int(),
})

const createSightingRequestSchema = z.object({
  sessionId: z.string(),
  species: z.string(),
  lat: z.number(),
  lng: z.number(),
  sensitive: z.boolean().optional(),
  mode: z.enum(['online', 'timetable']).optional(),
  clientId: z.string().optional(),
  seenAt: z.string().optional(),
})

const createSightingResponseSchema = z.object({
  sightingId: z.string(),
  merged: z.boolean(),
  deduplicated: z.boolean(),
  zone: z.string().optional(),
  cap: z.number().int().optional(),
  sensitive: z.boolean().optional(),
})

const queueSessionRequestSchema = z.object({
  sessionId: z.string(),
})

const joinQueueResponseSchema = z.object({
  queueEntryId: z.string(),
  sightingId: z.string(),
  status: z.enum(['active', 'waiting']),
  position: z.number().int(),
  viewMinutes: z.number().int().optional(),
  alreadyJoined: z.boolean(),
})

const leaveQueueResponseSchema = z.object({
  queueEntryId: z.string(),
  sightingId: z.string(),
  previousStatus: z.string(),
  status: z.literal('completed'),
  promotedSessionId: z.string().nullable(),
})

const closeSightingResponseSchema = z.object({
  sightingId: z.string(),
  status: z.literal('closed'),
  clearedQueueCount: z.number().int(),
})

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
    tags: [
      { name: 'System', description: 'Health and documentation' },
      { name: 'Sightings', description: 'Wildlife sightings and capacity-aware queue engine' },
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
              content: { 'application/json': { schema: healthReportSchema } },
            },
            '503': {
              description: 'The API is running but cannot reach the database.',
              content: { 'application/json': { schema: healthReportSchema } },
            },
          },
        },
      },
      '/sightings': {
        get: {
          tags: ['Sightings'],
          operationId: 'listSightings',
          summary: 'List active sightings with optional zone filter',
          requestParams: {
            query: z.object({
              zone: z.string().optional(),
            }),
          },
          responses: {
            '200': {
              description: 'Active sightings list.',
              content: {
                'application/json': {
                  schema: z.object({ sightings: z.array(sightingSummarySchema) }),
                },
              },
            },
          },
        },
        post: {
          tags: ['Sightings'],
          operationId: 'createSighting',
          summary: 'Create a sighting with road-snapping, deduplication, and idempotency',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: createSightingRequestSchema } },
          },
          responses: {
            '200': {
              description: 'Merged with an active sighting or deduplicated by clientId.',
              content: { 'application/json': { schema: createSightingResponseSchema } },
            },
            '201': {
              description: 'New sighting created.',
              content: { 'application/json': { schema: createSightingResponseSchema } },
            },
            '400': {
              description: 'Invalid payload, unknown species, or no road segment available.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
          },
        },
      },
      '/sightings/{id}/join': {
        post: {
          tags: ['Sightings'],
          operationId: 'joinSightingQueue',
          summary: 'Join the queue for an active sighting',
          requestParams: {
            path: z.object({ id: z.string() }),
          },
          requestBody: {
            required: true,
            content: { 'application/json': { schema: queueSessionRequestSchema } },
          },
          responses: {
            '200': {
              description: 'Session already had an active or waiting entry.',
              content: { 'application/json': { schema: joinQueueResponseSchema } },
            },
            '201': {
              description: 'Joined queue as active or waiting.',
              content: { 'application/json': { schema: joinQueueResponseSchema } },
            },
            '400': {
              description: 'Missing sighting id or sessionId.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
            '404': {
              description: 'Sighting not found.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
            '409': {
              description: 'Sighting is no longer active.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
          },
        },
      },
      '/sightings/{id}/leave': {
        post: {
          tags: ['Sightings'],
          operationId: 'leaveSightingQueue',
          summary: 'Leave a sighting queue and promote the next waiting session if needed',
          requestParams: {
            path: z.object({ id: z.string() }),
          },
          requestBody: {
            required: true,
            content: { 'application/json': { schema: queueSessionRequestSchema } },
          },
          responses: {
            '200': {
              description: 'Left queue; includes promotedSessionId when a slot opened.',
              content: { 'application/json': { schema: leaveQueueResponseSchema } },
            },
            '400': {
              description: 'Missing sighting id or sessionId.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
            '404': {
              description: 'Active or waiting queue entry not found.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
          },
        },
      },
      '/sightings/{id}/close': {
        post: {
          tags: ['Sightings'],
          operationId: 'closeSighting',
          summary: 'Close an active sighting and complete remaining queue entries',
          requestParams: {
            path: z.object({ id: z.string() }),
          },
          responses: {
            '200': {
              description: 'Sighting closed and remaining queue entries completed.',
              content: { 'application/json': { schema: closeSightingResponseSchema } },
            },
            '400': {
              description: 'Missing sighting id.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
            '404': {
              description: 'Sighting not found.',
              content: { 'application/json': { schema: errorResponseSchema } },
            },
            '409': {
              description: 'Sighting is already closed.',
              content: { 'application/json': { schema: errorResponseSchema } },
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

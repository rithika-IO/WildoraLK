import { Router } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import { createOpenApiDocument } from '../../openapi/document.ts'

/**
 * GET /openapi.json  the machine-readable API contract
 * GET /docs          interactive Swagger UI to read and try every endpoint
 *
 * Mounted only outside production (see app.ts). Swagger UI needs a slightly looser security
 * policy than the rest of the API (inline styles, no HTTPS upgrade on localhost), so it gets
 * its own Helmet settings instead of weakening the API's.
 */
export function createDocsRouter(): Router {
  const document = createOpenApiDocument()
  const router = Router()

  router.get('/openapi.json', (_req, res) => {
    res.json(document)
  })

  router.use(
    '/docs',
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:'], 'upgrade-insecure-requests': null },
      },
    }),
    swaggerUi.serve,
    swaggerUi.setup(document, { customSiteTitle: 'WildoraLK API docs' }),
  )

  return router
}

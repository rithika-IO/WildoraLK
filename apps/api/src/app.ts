import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import type { Queryable } from './db/pool.ts'
import { errorHandler } from './middleware/errorHandler.ts'
import { notFound } from './middleware/notFound.ts'
import { createHealthRouter } from './modules/health/health.routes.ts'

export interface AppDependencies {
  db: Queryable
  logger: Logger
  corsOrigins: string[]
}

/**
 * Builds the Express app without starting a server. Dependencies are passed in
 * (dependency injection), so tests can supply a fake database and a silent logger.
 */
export function createApp({ db, logger, corsOrigins }: AppDependencies): Express {
  const app = express()

  // Middleware runs in this order for every request.
  app.use(pinoHttp({ logger })) // log each request and attach req.log
  app.use(helmet()) // secure HTTP headers; also hides "X-Powered-By: Express"
  app.use(cors({ origin: corsOrigins })) // only our own web apps may call the API from a browser
  app.use(express.json({ limit: '100kb' })) // parse JSON bodies, reject oversized ones

  // Modules. Feature routes will be mounted under /api/v1 as each module is built.
  app.use('/health', createHealthRouter({ db, logger }))

  // These two must stay last.
  app.use(notFound)
  app.use(errorHandler)

  return app
}

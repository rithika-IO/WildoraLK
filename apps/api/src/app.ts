import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { Router, type Express } from 'express'
import helmet from 'helmet'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import type { Queryable } from './db/pool.ts'
import { errorHandler } from './middleware/errorHandler.ts'
import { notFound } from './middleware/notFound.ts'
import { createAuthRouter, type AuthRoutesDeps } from './modules/auth/auth.routes.ts'
import { createDocsRouter } from './modules/docs/docs.routes.ts'
import {
  createDriverAuthRouter,
  type DriverAuthRoutesDeps,
} from './modules/driverAuth/driverAuth.routes.ts'
import { createHealthRouter } from './modules/health/health.routes.ts'
import {
  createLicencesRouter,
  type LicencesRoutesDeps,
} from './modules/licences/licences.routes.ts'
import {
  createPasswordAuthRouter,
  type PasswordAuthRoutesDeps,
} from './modules/passwordAuth/passwordAuth.routes.ts'
import {
  createParkPackRouter,
  type ParkPackRoutesDeps,
} from './modules/parkPack/parkPack.routes.ts'
import { createRecordsRouter, type RecordsRoutesDeps } from './modules/records/records.routes.ts'
import { createRulesRouter, type RulesRoutesDeps } from './modules/rules/rules.routes.ts'
import {
  createSessionsRouter,
  type SessionsRoutesDeps,
} from './modules/sessions/sessions.routes.ts'

export interface AppDependencies {
  db: Queryable
  logger: Logger
  corsOrigins: string[]
  /** Serve /openapi.json and /docs. Off in production so the API surface is not advertised. */
  enableDocs?: boolean
  /** Feature modules under /api/v1. Optional so small tests can build the app without them. */
  auth?: AuthRoutesDeps
  driverAuth?: DriverAuthRoutesDeps
  passwordAuth?: PasswordAuthRoutesDeps
  licences?: LicencesRoutesDeps
  sessions?: SessionsRoutesDeps
  rules?: RulesRoutesDeps
  records?: RecordsRoutesDeps
  parkPack?: ParkPackRoutesDeps
  /** Proxies in front of the API (Railway: 1), so req.ip is the user's real address. */
  trustProxyHops?: number
}

/**
 * Builds the Express app without starting a server. Dependencies are passed in
 * (dependency injection), so tests can supply fakes and only the modules they need.
 */
export function createApp({
  db,
  logger,
  corsOrigins,
  enableDocs = false,
  auth,
  driverAuth,
  passwordAuth,
  licences,
  sessions,
  rules,
  records,
  parkPack,
  trustProxyHops = 0,
}: AppDependencies): Express {
  const app = express()
  // Behind a proxy every request seems to come from the proxy. Trusting exactly N hops makes
  // req.ip the user's address (rate limits need it) without trusting addresses users can fake.
  app.set('trust proxy', trustProxyHops)

  // Middleware runs in this order for every request.
  app.use(pinoHttp({ logger })) // log each request and attach req.log

  // Docs come before the global Helmet so they can use their own security headers.
  if (enableDocs) app.use(createDocsRouter())

  app.use(helmet()) // secure HTTP headers; also hides "X-Powered-By: Express"
  // Only our own web apps may call the API from a browser. `credentials` lets them send the
  // refresh-token cookie; it requires an explicit origin list (never '*').
  app.use(cors({ origin: corsOrigins, credentials: true }))
  app.use(express.json({ limit: '100kb' })) // parse JSON bodies, reject oversized ones
  app.use(cookieParser()) // fills req.cookies (only the refresh-token cookie is used)

  app.use('/health', createHealthRouter({ db, logger }))

  // Feature modules live under /api/v1 so a future v2 can run alongside without breaking apps.
  const v1 = Router()
  if (auth) v1.use(createAuthRouter(auth))
  if (driverAuth) v1.use(createDriverAuthRouter(driverAuth))
  if (passwordAuth) v1.use(createPasswordAuthRouter(passwordAuth))
  if (parkPack) v1.use('/park-pack', createParkPackRouter(parkPack))
  if (rules) v1.use('/admin/rules', createRulesRouter(rules))
  if (sessions) v1.use(createSessionsRouter(sessions))
  if (records) v1.use('/admin', createRecordsRouter(records))
  if (licences) v1.use('/admin', createLicencesRouter(licences))
  app.use('/api/v1', v1)

  // These two must stay last.
  app.use(notFound)
  app.use(errorHandler)

  return app
}

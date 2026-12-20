import type { NextFunction, Request, Response } from 'express'

interface HttpLikeError {
  status?: number
  expose?: boolean
  message?: string
}

/**
 * The single place where thrown errors become HTTP responses. Express recognises an error
 * handler by its four parameters, so `_next` must stay even though it is unused.
 *
 * Express 5 also forwards errors from async route handlers here automatically.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const error = (typeof err === 'object' && err !== null ? err : {}) as HttpLikeError
  const status =
    typeof error.status === 'number' && error.status >= 400 && error.status < 600
      ? error.status
      : 500

  if (status >= 500) {
    req.log.error({ err }, 'Unhandled error')
  } else {
    req.log.warn({ err }, 'Client error')
  }

  // Safe client errors (e.g. invalid JSON) keep their message. Server errors get a generic
  // message, so internal details and stack traces never reach the client.
  let message = 'Internal server error'
  if (status < 500) {
    message = error.expose && error.message ? error.message : 'Bad request'
  }
  res.status(status).json({ error: { message } })
}

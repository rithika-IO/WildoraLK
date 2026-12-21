import type { ErrorCode } from '@wildoralk/shared'
import type { NextFunction, Request, Response } from 'express'
import { AppError } from '../lib/errors.ts'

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
  // 1. Our own expected errors: status, code and message were chosen to be shown.
  if (err instanceof AppError) {
    req.log.warn({ code: err.code, status: err.status }, err.message)
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) },
    })
    return
  }

  // 2. Errors from Express itself (e.g. invalid JSON) carry an HTTP status.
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

  // Server errors get a generic message, so internal details and stack traces never leak.
  const code: ErrorCode = status >= 500 ? 'INTERNAL' : 'BAD_REQUEST'
  let message = 'Internal server error'
  if (status < 500) {
    message = error.expose && error.message ? error.message : 'Bad request'
  }
  res.status(status).json({ error: { code, message } })
}

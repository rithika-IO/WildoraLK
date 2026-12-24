import type { RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { rateLimited } from '../lib/errors.ts'

export interface RateLimitRule {
  windowMinutes: number
  /** Requests allowed per IP address in that window. */
  limit: number
}

/**
 * Limits how often one IP address may call an endpoint. This is the first line of defence for
 * sign-in: it slows down anyone trying many codes or many phone numbers. (The code service
 * also limits per phone number, which still works when an attacker changes IP.)
 *
 * The count is kept in this process's memory. That is fine for one API instance; with several
 * instances it would need a shared store such as Redis.
 */
export function createRateLimit({ windowMinutes, limit }: RateLimitRule): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8', // tells well-behaved clients when they may try again
    legacyHeaders: false,
    // Hand the error to our error handler so the body has the usual { error: { code } } shape.
    handler: (_req, _res, next) => next(rateLimited()),
  })
}

import type { Request, Response } from 'express'

/** Runs only when no route matched. Returns JSON instead of Express's default HTML page. */
export function notFound(req: Request, res: Response): void {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.path}` } })
}

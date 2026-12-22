import { createHash, randomBytes } from 'node:crypto'

/** 32 random bytes as URL-safe text: impossible to guess, safe in JSON and cookies. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url')
}

/**
 * SHA-256 is enough for long random tokens (unlike passwords, they cannot be guessed, so a
 * slow hash like Argon2 is not needed). We store only this hash, never the token itself.
 */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

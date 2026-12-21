import {
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto'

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

/**
 * A 6-digit code such as "042917". randomInt uses the operating system's secure random source,
 * unlike Math.random, whose output can be predicted.
 */
export function generateNumericCode(digits = 6): string {
  return randomInt(0, 10 ** digits)
    .toString()
    .padStart(digits, '0')
}

/**
 * Derives a separate key for one purpose from the main secret (HKDF). Using the JWT secret
 * directly for codes too would tie two features to one key; a derived key keeps them apart.
 */
export function deriveKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'wildoralk', purpose, 32))
}

/**
 * Keyed hash for SHORT secrets like 6-digit codes. A plain SHA-256 of a 6-digit code could be
 * reversed by trying all one million codes; without the server's key, that is impossible.
 */
export function hmacSha256(key: Buffer, value: string): string {
  return createHmac('sha256', key).update(value).digest('hex')
}

/**
 * Compares two hex hashes in constant time. A normal `===` stops at the first different
 * character, and that tiny timing difference can leak how much of a guess was right.
 */
export function safeEqualHex(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'hex')
  const bufferB = Buffer.from(b, 'hex')
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB)
}

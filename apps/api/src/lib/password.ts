import { hash, verify } from '@node-rs/argon2'

/**
 * Argon2id (the library's default variant) with the OWASP-recommended minimum settings:
 * 19 MiB of memory, 2 iterations, 1 thread. The memory cost is what makes large-scale
 * password guessing on stolen hashes expensive. The salt is generated automatically and
 * stored inside the hash string, so only that one string needs to be saved.
 */
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }

export function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, ARGON2_OPTIONS)
}

/** Constant-time comparison is handled inside the library. */
export function verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
  return verify(passwordHash, plainPassword)
}

/**
 * The three kinds of account in WildoraLK.
 * - driver:  a licensed safari jeep driver (driver app)
 * - visitor: a tourist on a safari (visitor web app)
 * - admin:   internal team member using the admin console (licence checks, rules, appeals)
 */
export const USER_ROLES = ['driver', 'visitor', 'admin'] as const

/** 'driver' | 'visitor' | 'admin', derived from the array so the two can never drift apart. */
export type UserRole = (typeof USER_ROLES)[number]

/** Narrows an unknown value (for example from a request body or a JWT) to a UserRole. */
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value)
}

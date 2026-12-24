import { ilike, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

/** In LIKE patterns % and _ are wildcards; escaping them makes the search literal. */
const escapeLike = (text: string) => text.replaceAll(/[\\%_]/g, String.raw`\$&`)

/** "The column contains this text", ignoring upper and lower case. */
export const contains = (column: PgColumn, text: string): SQL =>
  ilike(column, `%${escapeLike(text)}%`)

/** Phones are stored as +9477..., but admins type 077...: drop the spaces and the leading 0. */
export function phoneContains(column: PgColumn, text: string): SQL | undefined {
  const digits = text.replaceAll(/[\s-]/g, '').replace(/^0/, '')
  return digits ? contains(column, digits) : undefined
}

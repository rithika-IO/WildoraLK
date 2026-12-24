import type { SQLiteDatabase } from 'expo-sqlite'

/**
 * The part of expo-sqlite this app uses. Code that takes this instead of the whole library can
 * be tested on a computer with Node's built-in SQLite.
 */
export type Sql = Pick<SQLiteDatabase, 'execAsync' | 'getFirstAsync' | 'runAsync'>

/**
 * The tables on the phone, as numbered steps. Step 1 brings a new phone to version 1, step 2
 * brings it to version 2, and so on. NEVER edit a step that has been released: phones that ran
 * it will not run it again. Add a new step at the end instead (M2 turn times, M3 outbox).
 */
const MIGRATIONS = [
  `CREATE TABLE park_packs (
    park TEXT PRIMARY KEY NOT NULL,
    json TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    downloaded_at TEXT NOT NULL
  ) STRICT;`,
]

/** Brings the tables up to date. SQLite's own user_version remembers which steps have run. */
export async function migrate(db: Sql): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const done = row?.user_version ?? 0
  for (const [index, step] of MIGRATIONS.entries()) {
    if (index < done) continue
    try {
      // One transaction per step: a phone that dies half-way is never left in between.
      await db.execAsync(`BEGIN; ${step} PRAGMA user_version = ${index + 1}; COMMIT;`)
    } catch (error) {
      await db.execAsync('ROLLBACK').catch(() => undefined)
      throw error
    }
  }
}

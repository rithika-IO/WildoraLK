import { openDatabaseAsync } from 'expo-sqlite'
import { migrate, type Sql } from './database.ts'

let opening: Promise<Sql> | null = null

/** The app's one database, opened and migrated on first use. */
export function phoneDatabase(): Promise<Sql> {
  opening ??= (async () => {
    const db = await openDatabaseAsync('wildoralk.db')
    await migrate(db)
    return db
  })().catch((error: unknown) => {
    opening = null // let the next call try again
    throw error
  })
  return opening
}

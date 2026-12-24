import { PARK_ID, parkPackSchema, type ParkPack } from '@wildoralk/shared'
import type { Sql } from './database.ts'

export interface SavedPack {
  pack: ParkPack
  sizeBytes: number
  downloadedAt: string
}

/** Replaces the saved pack. One statement, so the old pack is there until the new one is. */
export async function savePack(db: Sql, pack: ParkPack, now: Date): Promise<SavedPack> {
  const json = JSON.stringify(pack)
  const sizeBytes = new TextEncoder().encode(json).length // bytes, not characters
  const downloadedAt = now.toISOString()
  await db.runAsync(
    `INSERT INTO park_packs (park, json, size_bytes, downloaded_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (park) DO UPDATE SET json = excluded.json, size_bytes = excluded.size_bytes,
       downloaded_at = excluded.downloaded_at`,
    [pack.park, json, sizeBytes, downloadedAt],
  )
  return { pack, sizeBytes, downloadedAt }
}

/**
 * The saved pack, or null. It is checked again when it is read: after an app update the old
 * file may have a format this version cannot read, and then the driver must download again.
 */
export async function loadPack(db: Sql): Promise<SavedPack | null> {
  const row = await db.getFirstAsync<{ json: string; size_bytes: number; downloaded_at: string }>(
    'SELECT json, size_bytes, downloaded_at FROM park_packs WHERE park = ?',
    [PARK_ID],
  )
  if (!row) return null
  const parsed = parkPackSchema.safeParse(JSON.parse(row.json))
  if (!parsed.success) return null
  return { pack: parsed.data, sizeBytes: row.size_bytes, downloadedAt: row.downloaded_at }
}

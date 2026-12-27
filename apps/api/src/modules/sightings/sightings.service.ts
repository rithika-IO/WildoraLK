import type { Logger } from 'pino'
import type { Queryable } from '../../db/pool.ts'

export interface SightingsServiceDeps {
  db: Queryable
  logger: Logger
}

export interface CreateSightingInput {
  sessionId: string
  species: string
  lat: number
  lng: number
  sensitive?: boolean
  mode?: 'online' | 'timetable'
  clientId?: string
  seenAt?: string
}

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode })
}

export function createSightingsService({ db, logger }: SightingsServiceDeps) {
  return {
    async createSighting(input: CreateSightingInput) {
      // 1. Skip duplicates from offline retry (US16)
      if (input.clientId) {
        const existing = await db.query<{ sighting_id: string }>(
          'SELECT sighting_id FROM sightings WHERE client_id = $1',
          [input.clientId],
        )
        const existingRow = existing.rows[0]
        if (existingRow) {
          return { sightingId: existingRow.sighting_id, merged: false, deduplicated: true }
        }
      }

      // 2. Get species cap & sensitivity rules
      const ruleRes = await db.query<{
        species_rule_id: string
        default_cap: number
        view_minutes: number
        sensitive: boolean
      }>(
        `SELECT species_rule_id, default_cap, view_minutes, sensitive
         FROM species_rules
         WHERE LOWER(species) = LOWER($1)
         LIMIT 1`,
        [input.species],
      )
      const rule = ruleRes.rows[0]
      if (!rule) throw httpError(400, `Unknown species: ${input.species}`)

      // 3. Snap GPS point to nearest road segment
      const snapRes = await db.query<{
        segment_id: string
        zone: string
        snapped_wkt: string
      }>(
        `SELECT
           segment_id,
           zone,
           ST_AsText(ST_ClosestPoint(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326))) AS snapped_wkt
         FROM road_segments
         ORDER BY geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)
         LIMIT 1`,
        [input.lng, input.lat],
      )
      const road = snapRes.rows[0]
      if (!road) throw httpError(400, 'No road segment available')

      const sensitive = input.sensitive ?? rule.sensitive
      const cap = sensitive ? 1 : rule.default_cap
      const seenAt = input.seenAt ?? new Date().toISOString()

      // 4. Merge into active sighting on same road within 10 minutes
      const dupRes = await db.query<{ sighting_id: string }>(
        `SELECT sighting_id
         FROM sightings
         WHERE status = 'active'
           AND species_rule_id = $1
           AND road_segment_id = $2
           AND received_at >= NOW() - INTERVAL '10 minutes'
         ORDER BY received_at DESC
         LIMIT 1`,
        [rule.species_rule_id, road.segment_id],
      )
      const dup = dupRes.rows[0]
      if (dup) {
        logger.info({ sightingId: dup.sighting_id }, 'Merged duplicate sighting')
        return { sightingId: dup.sighting_id, merged: true, deduplicated: false }
      }

      // 5. Save new sighting
      const insertRes = await db.query<{ sighting_id: string }>(
        `INSERT INTO sightings (
           session_id, species_rule_id, road_segment_id, location, zone,
           cap, view_minutes, sensitive, status, mode, client_id, seen_at
         )
         VALUES ($1, $2, $3, ST_GeomFromText($4, 4326), $5, $6, $7, $8, 'active', $9, $10, $11)
         RETURNING sighting_id`,
        [
          input.sessionId,
          rule.species_rule_id,
          road.segment_id,
          road.snapped_wkt,
          road.zone,
          cap,
          rule.view_minutes,
          sensitive,
          input.mode ?? 'online',
          input.clientId ?? null,
          seenAt,
        ],
      )
      const created = insertRes.rows[0]
      if (!created) throw httpError(500, 'Failed to create sighting')

      return {
        sightingId: created.sighting_id,
        merged: false,
        deduplicated: false,
        zone: road.zone,
        cap,
        sensitive,
      }
    },

    async listSightings(zone?: string) {
      const params: string[] = []
      let whereClause = `WHERE s.status = 'active'`

      if (zone) {
        params.push(zone)
        whereClause += ` AND LOWER(s.zone) = LOWER($1)`
      }

      const res = await db.query<{
        sighting_id: string
        species: string
        zone: string
        cap: number
        view_minutes: number
        sensitive: boolean
        status: string
        mode: string
        seen_at: string
        lng: number
        lat: number
        queue_count: number
      }>(
        `SELECT
           s.sighting_id,
           r.species,
           s.zone,
           s.cap,
           s.view_minutes,
           s.sensitive,
           s.status,
           s.mode,
           s.seen_at,
           ST_X(s.location::geometry) AS lng,
           ST_Y(s.location::geometry) AS lat,
           COUNT(q.queue_entry_id)::int AS queue_count
         FROM sightings s
         JOIN species_rules r ON r.species_rule_id = s.species_rule_id
         LEFT JOIN queue_entries q
           ON q.sighting_id = s.sighting_id
          AND q.status IN ('waiting', 'active')
         ${whereClause}
         GROUP BY s.sighting_id, r.species
         ORDER BY s.seen_at DESC`,
        params,
      )

      return res.rows.map((row) => ({
        sightingId: row.sighting_id,
        species: row.species,
        zone: row.zone,
        cap: row.cap,
        viewMinutes: row.view_minutes,
        sensitive: row.sensitive,
        status: row.status,
        mode: row.mode,
        seenAt: row.seen_at,
        location: { lat: row.lat, lng: row.lng },
        queueCount: row.queue_count,
      }))
    },
  }
}
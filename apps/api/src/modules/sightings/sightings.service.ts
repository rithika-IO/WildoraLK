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

export interface JoinQueueInput {
  sightingId: string
  sessionId: string
}

export interface LeaveQueueInput {
  sightingId: string
  sessionId: string
}

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode })
}

export function createSightingsService({ db, logger }: SightingsServiceDeps) {
  async function resolveBookingId(sessionId: string): Promise<string> {
    const bookingRes = await db.query<{ booking_id: string }>(
      `SELECT booking_id
       FROM session_bookings
       WHERE session_id = $1
         AND status <> 'cancelled'
       ORDER BY created_at DESC
       LIMIT 1`,
      [sessionId],
    )
    const bookingId = bookingRes.rows[0]?.booking_id
    if (!bookingId) {
      throw httpError(404, 'Active booking not found for session')
    }
    return bookingId
  }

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
           COUNT(q.entry_id)::int AS queue_count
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

    async joinSightingQueue(input: JoinQueueInput) {
      // 1. Check that the sighting exists and is active
      const sightingRes = await db.query<{
        sighting_id: string
        cap: number
        view_minutes: number
        status: string
      }>(
        `SELECT sighting_id, cap, view_minutes, status
         FROM sightings
         WHERE sighting_id = $1
         LIMIT 1`,
        [input.sightingId],
      )
      const sighting = sightingRes.rows[0]
      if (!sighting) throw httpError(404, 'Sighting not found')
      if (sighting.status !== 'active') throw httpError(409, 'Sighting is no longer active')

      // 2. Resolve booking_id from session_bookings
      const bookingId = await resolveBookingId(input.sessionId)

      // 3. Return existing active/waiting entry if present
      const existingRes = await db.query<{
        entry_id: string
        status: string
        position: number
      }>(
        `SELECT entry_id, status, position
         FROM queue_entries
         WHERE sighting_id = $1
           AND booking_id = $2
           AND status IN ('waiting', 'active')
         LIMIT 1`,
        [input.sightingId, bookingId],
      )
      const existing = existingRes.rows[0]
      if (existing) {
        return {
          queueEntryId: existing.entry_id,
          sightingId: input.sightingId,
          status: existing.status,
          position: existing.position,
          alreadyJoined: true,
        }
      }

      // 4. Compute active count & next positive position (satisfies CHECK position > 0 & UNIQUE (sighting_id, position))
      const countsRes = await db.query<{
        active_count: number
        max_position: number
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'active')::int AS active_count,
           COALESCE(MAX(position), 0)::int AS max_position
         FROM queue_entries
         WHERE sighting_id = $1`,
        [input.sightingId],
      )
      const activeCount = countsRes.rows[0]?.active_count ?? 0
      const position = (countsRes.rows[0]?.max_position ?? 0) + 1
      const status = activeCount < sighting.cap ? 'active' : 'waiting'

      // 5. Insert the new queue entry
      const insertRes = await db.query<{
        entry_id: string
      }>(
        `INSERT INTO queue_entries (sighting_id, booking_id, status, position)
         VALUES ($1, $2, $3, $4)
         RETURNING entry_id`,
        [input.sightingId, bookingId, status, position],
      )
      const created = insertRes.rows[0]
      if (!created) throw httpError(500, 'Failed to join queue')

      logger.info(
        { sightingId: input.sightingId, sessionId: input.sessionId, bookingId, status, position },
        'Joined sighting queue',
      )

      return {
        queueEntryId: created.entry_id,
        sightingId: input.sightingId,
        status,
        position,
        viewMinutes: sighting.view_minutes,
        alreadyJoined: false,
      }
    },

    async leaveSightingQueue(input: LeaveQueueInput) {
      // 1. Find the session's current waiting/active entry via session_bookings
      const entryRes = await db.query<{
        entry_id: string
        booking_id: string
        status: string
      }>(
        `SELECT q.entry_id, q.booking_id, q.status
         FROM queue_entries q
         JOIN session_bookings sb ON sb.booking_id = q.booking_id
         WHERE q.sighting_id = $1
           AND sb.session_id = $2
           AND q.status IN ('waiting', 'active')
         ORDER BY q.created_at DESC
         LIMIT 1`,
        [input.sightingId, input.sessionId],
      )
      const entry = entryRes.rows[0]
      if (!entry) throw httpError(404, 'Active or waiting queue entry not found')

      // 2. Mark this entry as completed/left
      await db.query(
        `UPDATE queue_entries
         SET status = 'completed', left_at = NOW()
         WHERE entry_id = $1`,
        [entry.entry_id],
      )

      // 3. If they held an active slot, promote the next waiting vehicle
      let promotedSessionId: string | null = null
      if (entry.status === 'active') {
        const nextRes = await db.query<{
          entry_id: string
          session_id: string
        }>(
          `SELECT q.entry_id, sb.session_id
           FROM queue_entries q
           JOIN session_bookings sb ON sb.booking_id = q.booking_id
           WHERE q.sighting_id = $1
             AND q.status = 'waiting'
           ORDER BY q.position ASC, q.entry_id ASC
           LIMIT 1`,
          [input.sightingId],
        )
        const nextEntry = nextRes.rows[0]
        if (nextEntry) {
          await db.query(
            `UPDATE queue_entries
             SET status = 'active'
             WHERE entry_id = $1`,
            [nextEntry.entry_id],
          )
          promotedSessionId = nextEntry.session_id

          // Re-index remaining waiting entries so positions stay 1, 2, 3...
          await db.query(
            `WITH ordered AS (
               SELECT entry_id, ROW_NUMBER() OVER (ORDER BY position ASC, entry_id ASC) AS new_pos
               FROM queue_entries
               WHERE sighting_id = $1
                 AND status = 'waiting'
             )
             UPDATE queue_entries q
             SET position = ordered.new_pos
             FROM ordered
             WHERE q.entry_id = ordered.entry_id`,
            [input.sightingId],
          )
        }
      }

      logger.info(
        { sightingId: input.sightingId, sessionId: input.sessionId, promotedSessionId },
        'Left sighting queue',
      )

      return {
        queueEntryId: entry.entry_id,
        sightingId: input.sightingId,
        previousStatus: entry.status,
        status: 'completed',
        promotedSessionId,
      }
    },

    async closeSighting(sightingId: string) {
      // 1. Check that the sighting exists and is active
      const sightingRes = await db.query<{
        sighting_id: string
        status: string
      }>(
        `SELECT sighting_id, status
         FROM sightings
         WHERE sighting_id = $1
         LIMIT 1`,
        [sightingId],
      )
      const sighting = sightingRes.rows[0]
      if (!sighting) throw httpError(404, 'Sighting not found')
      if (sighting.status !== 'active') throw httpError(409, 'Sighting is already closed')

      // 2. Mark the sighting as closed
      await db.query(
        `UPDATE sightings
         SET status = 'closed'
         WHERE sighting_id = $1`,
        [sightingId],
      )

      // 3. Complete any remaining waiting/active queue entries
      const clearedRes = await db.query<{ entry_id: string }>(
        `UPDATE queue_entries
         SET status = 'completed', left_at = NOW()
         WHERE sighting_id = $1
           AND status IN ('waiting', 'active')
         RETURNING entry_id`,
        [sightingId],
      )

      const clearedQueueCount = clearedRes.rows.length
      logger.info({ sightingId, clearedQueueCount }, 'Closed sighting')

      return {
        sightingId,
        status: 'closed',
        clearedQueueCount,
      }
    },
  }
}

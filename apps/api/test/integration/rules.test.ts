import { randomInt } from 'node:crypto'
import {
  colomboDate,
  parkRulesSchema,
  updateRulesRequestSchema,
  type ParkRules,
  type UpdateRulesRequest,
} from '@wildoralk/shared'
import { count, eq, inArray } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { auditLogs, safariSessions, sessionBookings } from '../../src/db/schema/index.ts'
import { SEED_IDS } from '../../src/db/seed/data.ts'
import { buildRealApp } from './helpers.ts'

const { app, pool, db, bearerFor } = buildRealApp()
const createdSessions: string[] = []
let admin = ''
let original: ParkRules

async function load(): Promise<ParkRules> {
  const res = await request(app).get('/api/v1/admin/rules').set('Authorization', admin)
  return parkRulesSchema.parse(res.body)
}
const save = (body: UpdateRulesRequest) =>
  request(app).put('/api/v1/admin/rules').set('Authorization', admin).send(body)
/** The current rules as a request, after `edit` has changed something. */
async function edited(edit: (body: UpdateRulesRequest) => void) {
  const body = updateRulesRequestSchema.parse(await load())
  edit(body)
  return body
}

beforeAll(async () => {
  admin = await bearerFor(SEED_IDS.users.admin)
  original = await load()
})
// Put the developer's own rules back, and remove the test sessions.
afterAll(async () => {
  const { version } = await load()
  await save(updateRulesRequestSchema.parse({ ...original, version }))
  if (createdSessions.length > 0) {
    await db.delete(sessionBookings).where(inArray(sessionBookings.sessionId, createdSessions))
    await db.delete(safariSessions).where(inArray(safariSessions.sessionId, createdSessions))
  }
  await pool.end()
})

async function newSession(daysAhead: number, capacity: number) {
  const [row] = await db
    .insert(safariSessions)
    .values({
      date: colomboDate(new Date(), daysAhead),
      slot: 'morning',
      block: `Rules ${randomInt(0, 1e9)}`,
      capacity,
    })
    .returning({ sessionId: safariSessions.sessionId })
  if (!row) throw new Error('Session missing')
  createdSessions.push(row.sessionId)
  return row.sessionId
}
async function capacityOf(sessionId: string) {
  const [row] = await db
    .select({ capacity: safariSessions.capacity })
    .from(safariSessions)
    .where(eq(safariSessions.sessionId, sessionId))
  return row?.capacity
}
/** A value inside 1..max that differs from the current one. */
const other = (value: number, max: number) => (value === max ? value - 1 : value + 1)

describe('US18 park rules (real database)', () => {
  it('saves a cap and a speed limit, raises the version, and logs old and new values', async () => {
    const before = await load()
    const cap = other(before.species[0]!.defaultCap, 10)
    const limit = other(before.zones[0]!.speedLimit, 80)
    const res = await save(
      await edited((body) => {
        body.species[0]!.defaultCap = cap
        body.zones[0]!.speedLimit = limit
      }),
    )
    expect(res.status).toBe(200)
    const after = await load()
    expect(after.version).toBe(before.version + 1)
    expect(after.species[0]!.defaultCap).toBe(cap)
    expect(after.zones[0]!.speedLimit).toBe(limit)
    expect(after.lastSaved).toMatchObject({
      by: 'Admin User (demo)',
      changes: [
        { from: before.species[0]!.defaultCap, to: cap },
        { from: before.zones[0]!.speedLimit, to: limit },
      ],
    })
  })

  it('TC106: one bad value means nothing at all is saved', async () => {
    const before = await load()
    const res = await save(
      await edited((body) => {
        body.settings.appealWindowDays = other(body.settings.appealWindowDays, 30)
        body.species[0]!.defaultCap = 0
      }),
    )
    expect(res.status).toBe(400)
    expect(await load()).toEqual(before)
  })

  it('saving without a change neither raises the version nor writes a log entry', async () => {
    const before = await load()
    expect((await save(await edited(() => undefined))).status).toBe(200)
    expect(await load()).toEqual(before)
  })

  it('five admins save at the same moment: one wins, the others are told to reload', async () => {
    const before = await load()
    const entries = async () => {
      const [row] = await db
        .select({ n: count() })
        .from(auditLogs)
        .where(eq(auditLogs.action, 'rules.updated'))
      return row?.n ?? 0
    }
    const logged = await entries()
    const bodies = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        edited((body) => {
          body.settings.outOfTurnMetres = 300 + n + (before.version % 100) * 6
        }),
      ),
    )
    const responses = await Promise.all(bodies.map((body) => save(body)))
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409])
    expect((await load()).version).toBe(before.version + 1)
    expect(await entries()).toBe(logged + 1)
  })

  it('a new capacity reaches future sessions, but not past or individually set ones', async () => {
    const { sessionCapacity } = (await load()).settings
    const next = other(sessionCapacity, 500)
    const [future, past, special] = [
      await newSession(2, sessionCapacity),
      await newSession(-1, sessionCapacity),
      await newSession(2, sessionCapacity === 1 ? 499 : 1),
    ]
    const specialBefore = await capacityOf(special)
    const res = await save(
      await edited((body) => {
        body.settings.sessionCapacity = next
      }),
    )
    expect(res.status).toBe(200)
    expect(await capacityOf(future)).toBe(next)
    expect(await capacityOf(past)).toBe(sessionCapacity)
    expect(await capacityOf(special)).toBe(specialBefore)
  })

  it('a capacity below the bookings keeps them and shows 0 places left', async () => {
    const { sessionCapacity } = (await load()).settings
    const session = await newSession(3, sessionCapacity)
    const { approved, owner } = SEED_IDS.drivers
    const { jeep1, jeep2 } = SEED_IDS.vehicles
    await db.insert(sessionBookings).values([
      { sessionId: session, driverId: approved, vehicleId: jeep1 },
      { sessionId: session, driverId: owner, vehicleId: jeep2 },
    ])
    await save(
      await edited((body) => {
        body.settings.sessionCapacity = 1
      }),
    )
    const res = await request(app)
      .get('/api/v1/sessions')
      .query({ date: colomboDate(new Date(), 3) })
      .set('Authorization', await bearerFor(SEED_IDS.users.approvedDriver))
    const shown = res.body.sessions.find((s: { sessionId: string }) => s.sessionId === session)
    expect(shown).toMatchObject({ capacity: 1, placesLeft: 0, myBookingId: expect.any(String) })
  })

  it('the database itself refuses a second settings row and an out-of-range cap', async () => {
    await expect(pool.query('INSERT INTO park_settings (settings_id) VALUES (2)')).rejects.toThrow(
      /park_settings_one_row/,
    )
    await expect(pool.query('UPDATE species_rules SET default_cap = 11')).rejects.toThrow(
      /species_rules_default_cap_range/,
    )
  })
})

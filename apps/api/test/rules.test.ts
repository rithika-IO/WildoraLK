import {
  listRuleFields,
  updateRulesRequestSchema,
  type ParkRules,
  type UpdateRulesRequest,
} from '@wildoralk/shared'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import { createAccessTokens } from '../src/modules/auth/accessTokens.ts'
import type { CurrentRules, RulesRepository } from '../src/modules/rules/rules.repository.ts'
import { createRulesService, planUpdate } from '../src/modules/rules/rules.service.ts'

const LEOPARD = '00000000-0000-4000-8000-000000000501'
const BEAR = '00000000-0000-4000-8000-000000000502'
const COAST = '00000000-0000-4000-8000-000000000402'
const ADMIN = '00000000-0000-4000-8000-000000000001'

const current: CurrentRules = {
  version: 4,
  settings: {
    sightingExpiryMinutes: 45,
    outOfTurnMetres: 200,
    pointsPerRuleBreak: 10,
    appealWindowDays: 7,
    sessionCapacity: 30,
  },
  species: [
    { speciesRuleId: LEOPARD, species: 'Leopard', defaultCap: 5, viewMinutes: 10 },
    { speciesRuleId: BEAR, species: 'Sloth bear', defaultCap: 4, viewMinutes: 8 },
  ],
  zones: [{ zoneId: COAST, name: 'Block 1 coast', speedLimit: 25 }],
}
/** The request an admin sends without touching anything. */
const unchanged = (): UpdateRulesRequest => updateRulesRequestSchema.parse(current)

describe('planUpdate (US18)', () => {
  it('lists each change with its name, unit, old and new value', () => {
    const body = unchanged()
    body.species[0]!.defaultCap = 4
    body.zones[0]!.speedLimit = 20
    body.settings.sessionCapacity = 40
    const plan = planUpdate(current, body)
    expect(plan?.changes).toEqual([
      { name: 'Leopard: jeeps at a time', unit: 'jeeps', from: 5, to: 4 },
      { name: 'Block 1 coast: speed limit', unit: 'km/h', from: 25, to: 20 },
      { name: 'Jeeps per session', unit: 'jeeps', from: 30, to: 40 },
    ])
    expect(plan?.next.species[0]).toMatchObject({ species: 'Leopard', defaultCap: 4 })
  })

  it('matches species by id, so the order of the list does not matter', () => {
    const body = unchanged()
    body.species.reverse()
    expect(planUpdate(current, body)).toBeNull()
  })

  it('refuses an old version, and a list with a missing, repeated or unknown row', () => {
    const conflict = expect.objectContaining({ status: 409 })
    expect(() => planUpdate(current, { ...unchanged(), version: 3 })).toThrow(conflict)
    const [leopard, bear] = unchanged().species
    const unknown = { ...bear!, speciesRuleId: COAST }
    for (const species of [[leopard!], [leopard!, leopard!], [leopard!, unknown]]) {
      expect(() => planUpdate(current, { ...unchanged(), species })).toThrow(conflict)
    }
    expect(() => planUpdate(current, { ...unchanged(), zones: [] })).toThrow(conflict)
  })
})

describe('allowed ranges', () => {
  it('every rule accepts its minimum and maximum, and nothing beyond or in between', () => {
    for (const field of listRuleFields(current)) {
      const tryValue = (value: number) => {
        const body: Record<string, unknown> = structuredClone(unchanged())
        const keys = field.path.split('.')
        const last = keys.pop()!
        const target = keys.reduce(
          (node, key) => node[key] as Record<string, unknown>,
          body as Record<string, unknown>,
        )
        target[last] = value
        return updateRulesRequestSchema.safeParse(body)
      }
      expect(tryValue(field.min).success).toBe(true)
      expect(tryValue(field.max).success).toBe(true)
      for (const bad of [field.min - 1, field.max + 1, field.min + 0.5, Number.NaN]) {
        const result = tryValue(bad)
        expect(result.error?.issues[0]?.path.join('.')).toBe(field.path)
        expect(result.error?.issues[0]?.message).toContain(`from ${field.min} to ${field.max}`)
      }
    }
  })
})

describe('rules routes', () => {
  const accessTokens = createAccessTokens('unit-test-secret-at-least-32-characters!!')
  let saves = 0
  const rules: RulesRepository = {
    find: async (): Promise<ParkRules> => ({ ...current, lastSaved: null }),
    async update(_adminId, _at, decide) {
      if (decide(current)) saves += 1
    },
  }
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: [],
    rules: {
      rulesService: createRulesService({ rules, logger: pino({ level: 'silent' }) }),
      accessTokens,
    },
  })
  const bearer = async (role: 'admin' | 'driver') =>
    `Bearer ${(await accessTokens.sign({ userId: ADMIN, role }, new Date())).token}`
  const put = async (body: object, role: 'admin' | 'driver' = 'admin') =>
    request(app)
      .put('/api/v1/admin/rules')
      .set('Authorization', await bearer(role))
      .send(body)

  it('is for admins only', async () => {
    expect((await request(app).get('/api/v1/admin/rules')).status).toBe(401)
    expect((await put(unchanged(), 'driver')).status).toBe(403)
  })

  it('TC106: a cap of 0 is refused, named, and nothing is saved', async () => {
    const body = unchanged()
    body.species[1]!.defaultCap = 0
    const res = await put(body)
    expect(res.status).toBe(400)
    expect(res.body.error.fields).toEqual([
      { path: 'species.1.defaultCap', message: 'Enter a whole number from 1 to 10 jeeps.' },
    ])
    expect(saves).toBe(0)
  })

  it('saves a valid change', async () => {
    const body = unchanged()
    body.settings.appealWindowDays = 14
    expect((await put(body)).status).toBe(200)
    expect(saves).toBe(1)
  })
})

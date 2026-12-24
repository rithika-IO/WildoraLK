import type { Jeep, LicenceDecision, LicenceStatus } from '@wildoralk/shared'
import { pino } from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import type { Queryable } from '../src/db/pool.ts'
import { createAccessTokens } from '../src/modules/auth/accessTokens.ts'
import type {
  DecisionToSave,
  LicenceRecord,
  LicencesRepository,
} from '../src/modules/licences/licences.repository.ts'
import { createLicencesService } from '../src/modules/licences/licences.service.ts'

const NOW = new Date('2026-12-24T04:00:00Z') // only used by the injected clock
const DRIVER = '00000000-0000-4000-8000-000000000203'
const ADMIN = '00000000-0000-4000-8000-000000000001'
const reviewed = { licenceNo: 'DWC-0042', jeepPermitNo: 'YP-118' }
const approve: LicenceDecision = {
  decision: 'approve',
  reviewed,
  licenceExpiry: '2028-01-31',
  checks: {
    licenceMatchesRecord: true,
    licenceNotExpired: true,
    permitMatchesJeep: true,
    identityConfirmed: true,
  },
}
const jeep: Jeep = {
  vehicleId: '00000000-0000-4000-8000-000000000301',
  regNo: 'WP-1',
  permitNo: 'YP-118',
  seats: 6,
  operator: null,
  retired: false,
}

/** One driver, an optional jeep, and an SMS outbox. */
function world(options: { status?: LicenceStatus; jeeps?: Jeep[]; smsFails?: boolean } = {}) {
  const record: LicenceRecord = {
    driverId: DRIVER,
    fullName: 'Nuwan',
    phone: '+94771234567',
    ...reviewed,
    licenceStatus: options.status ?? 'pending',
    submittedAt: NOW.toISOString(),
    licenceExpiry: null,
    statusReason: null,
    decidedBy: null,
    decidedAt: null,
  }
  const jeeps = options.jeeps ?? [jeep]
  const saved: DecisionToSave[] = []
  const outbox: string[] = []
  const failWith: { constraint?: string } = {}
  const licences: LicencesRepository = {
    findPage: async () => ({ items: [], total: 0 }),
    countByStatus: async () => ({ pending: 1, approved: 0, rejected: 0, suspended: 0 }),
    findRecord: async (id) => (id === DRIVER ? { ...record } : null),
    findHistory: async () => [],
    findJeepByPermit: async (permit) => jeeps.find((j) => j.permitNo === permit) ?? null,
    listOperators: async () => [],
    async saveDecision(decision) {
      const { expected, next } = decision
      if (
        record.licenceStatus !== expected.status ||
        record.licenceNo !== expected.licenceNo ||
        record.jeepPermitNo !== expected.jeepPermitNo
      ) {
        return null
      }
      record.licenceStatus = next.status
      record.statusReason = next.reason
      saved.push(decision)
      return { cancelledBookings: next.status === 'suspended' ? 2 : 0 }
    },
    async createJeep(input) {
      if (failWith.constraint) {
        throw Object.assign(new Error('Failed query'), {
          cause: { code: '23505', constraint: failWith.constraint },
        })
      }
      jeeps.push({ ...jeep, ...input, operator: null })
    },
  }
  const service = createLicencesService({
    licences,
    logger: pino({ level: 'silent' }),
    now: () => NOW,
    sms: {
      async send(_phone, message) {
        if (options.smsFails) throw new Error('gateway down')
        outbox.push(message)
      },
    },
  })
  const decide = (decision: LicenceDecision) => service.decide(ADMIN, DRIVER, decision)
  return { service, record, saved, outbox, failWith, decide }
}

describe('licence decisions (US02)', () => {
  it('approves, links the jeep, and texts the driver', async () => {
    const w = world()
    await expect(w.decide(approve)).resolves.toMatchObject({ licenceStatus: 'approved' })
    expect(w.saved[0]).toMatchObject({
      adminId: ADMIN,
      auditAction: 'licence.approved',
      next: { link: { vehicleId: jeep.vehicleId, operatorId: null }, licenceExpiry: '2028-01-31' },
    })
    expect(w.outbox).toEqual([expect.stringContaining('approved')])
  })

  it('refuses an expired licence even with "not expired" ticked, but accepts today', async () => {
    await expect(world().decide({ ...approve, licenceExpiry: '2026-12-23' })).rejects.toMatchObject(
      {
        status: 400,
        fields: [{ path: 'licenceExpiry' }],
      },
    )
    await expect(world().decide({ ...approve, licenceExpiry: '2026-12-24' })).resolves.toBeDefined()
  })

  it('refuses approval when no registered jeep has the permit number', async () => {
    const w = world({ jeeps: [] })
    await expect(w.decide(approve)).rejects.toMatchObject({ status: 409 })
    expect(w.saved).toHaveLength(0)
  })

  it('refuses the decision if the driver changed their details meanwhile', async () => {
    const w = world()
    w.record.licenceNo = 'DWC-9999'
    await expect(w.decide(approve)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('changed while you were reviewing'),
    })
    expect(w.outbox).toHaveLength(0)
  })

  it('rejects with the reason in the text message', async () => {
    const w = world()
    await w.decide({ decision: 'reject', reviewed, reason: 'Permit photo is unreadable.' })
    expect(w.record).toMatchObject({
      licenceStatus: 'rejected',
      statusReason: 'Permit photo is unreadable.',
    })
    expect(w.outbox[0]).toContain('Permit photo is unreadable.')
  })

  it('suspends an approved driver and reinstates them, clearing the reason', async () => {
    const w = world({ status: 'approved' })
    await w.decide({ decision: 'suspend', reviewed, reason: 'Repeated speeding.' })
    expect(w.record.licenceStatus).toBe('suspended')
    expect(w.outbox.at(-1)).toContain('Your future bookings (2) were cancelled.')
    await w.decide({ decision: 'reinstate', reviewed, licenceExpiry: '2028-01-31' })
    expect(w.record).toMatchObject({ licenceStatus: 'approved', statusReason: null })
  })

  it.each([
    ['approve a rejected driver', 'rejected', approve],
    ['reject an approved driver', 'approved', { decision: 'reject', reviewed, reason: 'x' }],
    ['suspend a pending driver', 'pending', { decision: 'suspend', reviewed, reason: 'x' }],
  ] as const)('cannot %s', async (_name, status, decision) => {
    await expect(world({ status }).decide(decision)).rejects.toMatchObject({ status: 409 })
  })

  it('keeps the decision when the text message fails', async () => {
    const w = world({ smsFails: true })
    await expect(w.decide(approve)).resolves.toMatchObject({ licenceStatus: 'approved' })
  })
})

describe('registering a jeep', () => {
  const input = { regNo: 'WP-2', permitNo: 'YP-200', seats: 6, operatorId: null }

  it('returns the new jeep, and explains duplicates', async () => {
    const w = world()
    await expect(w.service.registerJeep(ADMIN, input)).resolves.toMatchObject({ regNo: 'WP-2' })
    w.failWith.constraint = 'vehicles_permit_no_unique'
    await expect(w.service.registerJeep(ADMIN, input)).rejects.toMatchObject({
      status: 409,
      message: 'A jeep with this permit number is already registered.',
    })
    w.failWith.constraint = 'vehicles_reg_no_unique'
    await expect(w.service.registerJeep(ADMIN, input)).rejects.toMatchObject({ status: 409 })
  })

  it('refuses an operator that is not on the list', async () => {
    await expect(
      world().service.registerJeep(ADMIN, { ...input, operatorId: DRIVER }),
    ).rejects.toMatchObject({ status: 400, fields: [{ path: 'operatorId' }] })
  })
})

describe('admin routes', () => {
  const accessTokens = createAccessTokens('unit-test-secret-at-least-32-characters!!')
  const base = '/api/v1/admin/licence-requests'
  const app = createApp({
    db: { query: async () => ({ rows: [] }) } as Queryable,
    logger: pino({ level: 'silent' }),
    corsOrigins: [],
    licences: { licencesService: world().service, accessTokens },
  })
  const bearer = async (role: 'admin' | 'driver' | 'visitor') =>
    `Bearer ${(await accessTokens.sign({ userId: ADMIN, role }, new Date())).token}`

  it('needs a signed-in admin on every route', async () => {
    const routes = [
      ['get', base],
      ['get', `${base}/${DRIVER}`],
      ['patch', `${base}/${DRIVER}`],
      ['get', '/api/v1/admin/operators'],
      ['post', '/api/v1/admin/vehicles'],
    ] as const
    const statusOf = async (method: 'get' | 'patch' | 'post', path: string, auth = '') => {
      const agent = request(app)
      return (await agent[method](path).set('Authorization', auth)).status
    }
    for (const [method, path] of routes) {
      expect(await statusOf(method, path)).toBe(401)
      expect(await statusOf(method, path, await bearer('driver'))).toBe(403)
      expect(await statusOf(method, path, await bearer('visitor'))).toBe(403)
    }
  })

  it('TC104: a rejection without a reason is a 400 that names the field', async () => {
    const res = await request(app)
      .patch(`${base}/${DRIVER}`)
      .set('Authorization', await bearer('admin'))
      .send({ decision: 'reject', reviewed, reason: ' ' })
    expect(res.status).toBe(400)
    expect(res.body.error.fields).toEqual([{ path: 'reason', message: 'A reason is required.' }])
  })

  it('a malformed or unknown driver id is a 404', async () => {
    for (const id of ['not-a-uuid', '00000000-0000-4000-8000-00000000ffff']) {
      const res = await request(app)
        .get(`${base}/${id}`)
        .set('Authorization', await bearer('admin'))
      expect(res.status).toBe(404)
    }
  })
})

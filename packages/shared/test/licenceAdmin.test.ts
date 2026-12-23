import { describe, expect, it } from 'vitest'
import {
  colomboDate,
  createApiClient,
  licenceDecisionSchema,
  licenceQueueQuerySchema,
  registerJeepRequestSchema,
} from '../src/index.ts'

const reviewed = { licenceNo: 'DWC-1', jeepPermitNo: 'YP-1' }
const checks = {
  licenceMatchesRecord: true,
  licenceNotExpired: true,
  permitMatchesJeep: true,
  identityConfirmed: true,
}

describe('licenceDecisionSchema', () => {
  it('accepts an approval only with all four checks ticked', () => {
    const approve = { decision: 'approve', reviewed, licenceExpiry: '2028-01-31', checks }
    expect(licenceDecisionSchema.safeParse(approve).success).toBe(true)
    for (const key of Object.keys(checks)) {
      const missingOne = { ...approve, checks: { ...checks, [key]: false } }
      expect(licenceDecisionSchema.safeParse(missingOne).success).toBe(false)
    }
  })

  it.each(['reject', 'suspend'])(
    'TC104: %s needs a reason, and spaces do not count',
    (decision) => {
      for (const body of [
        { decision, reviewed },
        { decision, reviewed, reason: '   ' },
      ]) {
        const result = licenceDecisionSchema.safeParse(body)
        expect(result.error?.issues[0]?.message).toBe('A reason is required.')
      }
    },
  )

  it('rejects an impossible date', () => {
    const body = { decision: 'reinstate', reviewed, licenceExpiry: '2027-02-30' }
    expect(licenceDecisionSchema.safeParse(body).success).toBe(false)
  })
})

describe('other admin schemas', () => {
  it('fills in queue defaults and turns query strings into numbers', () => {
    expect(licenceQueueQuerySchema.parse({ page: '2' })).toEqual({
      status: 'pending',
      search: '',
      page: 2,
      limit: 20,
    })
    expect(licenceQueueQuerySchema.safeParse({ limit: '5000' }).success).toBe(false)
  })

  it('normalises jeep numbers the same way as driver sign-up, so permits can match', () => {
    expect(
      registerJeepRequestSchema.parse({
        regNo: 'wp cab-1234',
        permitNo: 'yp 118',
        seats: '6',
        operatorId: null,
      }),
    ).toEqual({ regNo: 'WPCAB-1234', permitNo: 'YP118', seats: 6, operatorId: null })
  })
})

describe('colomboDate', () => {
  it('is already tomorrow in Sri Lanka when it is late evening in UTC', () => {
    expect(colomboDate(new Date('2026-12-23T18:29:00Z'))).toBe('2026-12-23')
    expect(colomboDate(new Date('2026-12-23T18:30:00Z'))).toBe('2026-12-24')
    expect(colomboDate(new Date('2026-12-31T10:00:00Z'), 1)).toBe('2027-01-01')
  })
})

describe('admin client calls', () => {
  it('builds the queue URL safely from user input', async () => {
    let url = ''
    const fetchImpl = (async (input: RequestInfo | URL) => {
      url = String(input)
      return Response.json({
        items: [],
        page: 1,
        limit: 20,
        total: 0,
        counts: { pending: 0, approved: 0, rejected: 0, suspended: 0 },
      })
    }) as typeof fetch
    await createApiClient('http://api', fetchImpl).getLicenceQueue({ search: 'a&status=approved' })
    expect(url).toBe('http://api/api/v1/admin/licence-requests?search=a%26status%3Dapproved')
  })
})

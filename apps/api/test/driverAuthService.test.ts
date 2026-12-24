import { describe, expect, it } from 'vitest'
import { CODE_RULES } from '../src/modules/driverAuth/driverAuth.service.ts'
import { driverAuthWorld } from './fakes/driverAuth.ts'

const nuwan = {
  fullName: 'Nuwan Bandara',
  phone: '+94771234567',
  licenceNo: 'DWC-0042',
  jeepPermitNo: 'YP-118',
}

/** Registers Nuwan, waits out the resend timer, and returns the world. */
async function registered() {
  const world = driverAuthWorld()
  await world.service.register(nuwan)
  return world
}

describe('register (US01 criterion 1)', () => {
  it('creates a pending driver and texts a code (TC101)', async () => {
    const world = driverAuthWorld()
    const answer = await world.service.register(nuwan)

    expect(world.profiles).toEqual([
      expect.objectContaining({ licenceNo: 'DWC-0042', licenceStatus: 'pending' }),
    ])
    expect(world.outbox).toHaveLength(1)
    expect(answer).toMatchObject({ phone: nuwan.phone, codeTtlSeconds: 300 })
  })

  it('stores only a keyed hash of the code, never the code itself', async () => {
    const world = await registered()
    const code = world.lastCodeFor(nuwan.phone)
    expect(world.codes[0]?.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(world.codes[0]?.codeHash).not.toContain(code)
  })

  it('refuses a licence that is already registered (TC102)', async () => {
    const world = await registered()
    await expect(world.service.register({ ...nuwan, phone: '+94779999999' })).rejects.toMatchObject(
      { status: 409, code: 'LICENCE_TAKEN' },
    )
    expect(world.accounts).toHaveLength(1)
  })

  it('refuses a phone number that already has an account', async () => {
    const world = await registered()
    await expect(world.service.register({ ...nuwan, licenceNo: 'DWC-0099' })).rejects.toMatchObject(
      { status: 409, code: 'PHONE_TAKEN' },
    )
  })

  it('turns a lost race on the UNIQUE constraint into the same friendly 409', async () => {
    const world = driverAuthWorld()
    world.failNextInsertWith.constraint = 'driver_profiles_licence_no_unique'
    await expect(world.service.register(nuwan)).rejects.toMatchObject({ code: 'LICENCE_TAKEN' })
  })

  it('does not hide unexpected database errors', async () => {
    const world = driverAuthWorld()
    world.failNextInsertWith.constraint = 'something_else'
    await expect(world.service.register(nuwan)).rejects.toThrow('Failed query')
  })
})

describe('requestCode (D-02)', () => {
  it('sends nothing to unknown numbers but answers the same way', async () => {
    const world = driverAuthWorld()
    const answer = await world.service.requestCode('+94770001111')
    expect(world.outbox).toHaveLength(0)
    expect(answer).toMatchObject({ phone: '+94770001111', codeTtlSeconds: 300 })
  })

  it('waits 45 seconds before sending another code', async () => {
    const world = await registered()
    world.advance(10)
    const early = await world.service.requestCode(nuwan.phone)
    expect(world.outbox).toHaveLength(1) // no new SMS
    expect(new Date(early.resendAvailableAt).getTime()).toBe(
      world.codes[0]!.createdAt.getTime() + CODE_RULES.resendAfterSeconds * 1000,
    )

    world.advance(35)
    await world.service.requestCode(nuwan.phone)
    expect(world.outbox).toHaveLength(2)
  })

  it('sends at most 5 codes per hour to one number', async () => {
    const world = await registered()
    for (let i = 0; i < 10; i++) {
      world.advance(CODE_RULES.resendAfterSeconds)
      await world.service.requestCode(nuwan.phone)
    }
    expect(world.outbox).toHaveLength(CODE_RULES.maxPerHour)

    world.advance(3600)
    await world.service.requestCode(nuwan.phone)
    expect(world.outbox).toHaveLength(CODE_RULES.maxPerHour + 1)
  })
})

describe('verifyCode (D-02b)', () => {
  it('signs the driver in with the right code, once', async () => {
    const world = await registered()
    const code = world.lastCodeFor(nuwan.phone)

    const issued = await world.service.verifyCode(nuwan.phone, code)
    expect(issued.session.user).toMatchObject({ role: 'driver', phone: nuwan.phone })
    expect(issued.refreshToken).toEqual(expect.any(String))

    await expect(world.service.verifyCode(nuwan.phone, code)).rejects.toMatchObject({
      code: 'CODE_EXPIRED',
    })
  })

  it('counts wrong codes and locks the code after 5', async () => {
    const world = await registered()
    const code = world.lastCodeFor(nuwan.phone)
    const wrong = code === '000000' ? '111111' : '000000'

    await expect(world.service.verifyCode(nuwan.phone, wrong)).rejects.toMatchObject({
      status: 400,
      code: 'CODE_INVALID',
      message: 'That code is not right. 4 tries left.',
    })
    for (let i = 0; i < 3; i++) {
      await expect(world.service.verifyCode(nuwan.phone, wrong)).rejects.toMatchObject({
        code: 'CODE_INVALID',
      })
    }
    await expect(world.service.verifyCode(nuwan.phone, wrong)).rejects.toMatchObject({
      code: 'CODE_EXPIRED',
      message: 'Too many wrong codes. Ask for a new code.',
    })
    // Even the right code no longer works: guessing all million codes is not possible.
    await expect(world.service.verifyCode(nuwan.phone, code)).rejects.toMatchObject({
      code: 'CODE_EXPIRED',
    })
  })

  it('rejects a code after 5 minutes', async () => {
    const world = await registered()
    const code = world.lastCodeFor(nuwan.phone)
    world.advance(CODE_RULES.ttlSeconds)
    await expect(world.service.verifyCode(nuwan.phone, code)).rejects.toMatchObject({
      code: 'CODE_EXPIRED',
    })
  })

  it('only accepts the newest code', async () => {
    const world = await registered()
    const first = world.lastCodeFor(nuwan.phone)
    world.advance(CODE_RULES.resendAfterSeconds)
    await world.service.requestCode(nuwan.phone)
    const second = world.lastCodeFor(nuwan.phone)
    if (first !== second) {
      await expect(world.service.verifyCode(nuwan.phone, first)).rejects.toMatchObject({
        code: 'CODE_INVALID',
      })
    }
    await expect(world.service.verifyCode(nuwan.phone, second)).resolves.toBeDefined()
  })

  it('gives CODE_EXPIRED for a number that never asked for a code', async () => {
    const world = driverAuthWorld()
    await expect(world.service.verifyCode('+94770001111', '123456')).rejects.toMatchObject({
      code: 'CODE_EXPIRED',
    })
  })
})

describe('resubmitLicence (US01 alternate flow)', () => {
  it('lets a rejected driver correct the details and go back to pending', async () => {
    const world = await registered()
    const userId = world.accounts[0]!.userId
    Object.assign(world.profiles[0]!, { licenceStatus: 'rejected', statusReason: 'Wrong permit' })

    const me = await world.service.resubmitLicence(userId, {
      licenceNo: 'DWC-0042',
      jeepPermitNo: 'YP-119',
    })
    expect(me.driver).toMatchObject({
      jeepPermitNo: 'YP-119',
      licenceStatus: 'pending',
      statusReason: null,
    })
  })

  it('refuses once the licence is approved', async () => {
    const world = await registered()
    world.profiles[0]!.licenceStatus = 'approved'
    await expect(
      world.service.resubmitLicence(world.accounts[0]!.userId, {
        licenceNo: 'DWC-0042',
        jeepPermitNo: 'YP-119',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' })
  })

  it("refuses another driver's licence number", async () => {
    const world = await registered()
    await world.service.register({ ...nuwan, phone: '+94775555555', licenceNo: 'DWC-0777' })
    await expect(
      world.service.resubmitLicence(world.accounts[0]!.userId, {
        licenceNo: 'DWC-0777',
        jeepPermitNo: 'YP-118',
      }),
    ).rejects.toMatchObject({ code: 'LICENCE_TAKEN' })
  })
})

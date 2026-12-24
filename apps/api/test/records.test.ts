import {
  updateDriverRequestSchema,
  updateOperatorRequestSchema,
  updateVehicleRequestSchema,
  type DriverEdit,
  type VehicleEdit,
} from '@wildoralk/shared'
import { describe, expect, it } from 'vitest'
import {
  difference,
  type DriverFacts,
  type VehicleFacts,
} from '../src/modules/records/records.repository.ts'
import {
  checkDriverEdit,
  checkOperatorEdit,
  checkVehicleEdit,
} from '../src/modules/records/records.service.ts'

const NOW = new Date('2026-12-24T04:00:00Z')
const jeep = {
  vehicleId: 'jeep-1',
  regNo: 'WP-1234',
  permitNo: 'YP-118',
  operatorId: null,
  retired: false,
}
const driver: DriverFacts = {
  version: 3,
  fullName: 'Nuwan',
  phone: '+94771234567',
  licenceStatus: 'approved',
  licenceExpiry: '2027-06-30',
  vehicleId: 'jeep-1',
  chosenJeep: jeep,
  bookedDates: ['2026-12-28'],
}
const driverEdit: DriverEdit = {
  version: 3,
  fullName: 'Nuwan',
  phone: '+94771234567',
  licenceExpiry: '2027-06-30',
  jeepRegNo: 'WP-1234',
}
const field = (path: string) =>
  expect.objectContaining({ fields: [{ path, message: expect.any(String) }] })
const status = (code: number) => expect.objectContaining({ status: code })

describe('checkDriverEdit', () => {
  const check = (facts: Partial<DriverFacts>, edit: Partial<DriverEdit> = {}) =>
    checkDriverEdit({ ...driver, ...facts }, { ...driverEdit, ...edit }, NOW)

  it('allows a normal edit, and an old expired date that is not being changed', () => {
    expect(() => check({}, { fullName: 'Nuwan Silva' })).not.toThrow()
    expect(() =>
      check({ licenceExpiry: '2026-01-01' }, { licenceExpiry: '2026-01-01' }),
    ).not.toThrow()
  })

  it('refuses an old version', () => {
    expect(() => check({}, { version: 2 })).toThrow(status(409))
  })

  it('refuses a new expiry date in the past, or before a booked session', () => {
    expect(() => check({}, { licenceExpiry: '2026-12-23' })).toThrow(field('licenceExpiry'))
    expect(() => check({}, { licenceExpiry: '2026-12-27' })).toThrow(field('licenceExpiry'))
    expect(() => check({}, { licenceExpiry: '2026-12-28' })).not.toThrow()
    expect(() => check({}, { licenceExpiry: null })).toThrow(field('licenceExpiry'))
  })

  it('needs a jeep that exists and is in use, but lets a driver keep a retired one', () => {
    expect(() => check({}, { jeepRegNo: null })).toThrow(field('jeepRegNo'))
    expect(() => check({ chosenJeep: null })).toThrow(field('jeepRegNo'))
    const retired = { ...jeep, retired: true }
    expect(() => check({ vehicleId: 'other', chosenJeep: retired })).toThrow(field('jeepRegNo'))
    expect(() => check({ licenceStatus: 'suspended', chosenJeep: retired })).not.toThrow()
  })

  it('a pending driver gets a jeep and expiry date only through the approval', () => {
    const pending = { licenceStatus: 'pending', licenceExpiry: null, vehicleId: null } as const
    expect(() => check(pending)).toThrow(status(409))
    const none = { licenceExpiry: null, jeepRegNo: null }
    expect(() => check({ ...pending, chosenJeep: null }, none)).not.toThrow()
    // An expiry date that is already there may stay; it just cannot be changed here.
    const dated = { ...pending, licenceExpiry: '2028-06-30', chosenJeep: null }
    expect(() => check(dated, { ...none, licenceExpiry: '2028-06-30' })).not.toThrow()
    expect(() => check(dated, none)).toThrow(status(409))
  })
})

describe('checkVehicleEdit', () => {
  const facts: VehicleFacts = {
    ...jeep,
    operatorId: 'op-1',
    version: 1,
    seats: 6,
    approvedDrivers: [],
    chosenOperator: { status: 'suspended' },
  }
  const edit: VehicleEdit = {
    version: 1,
    regNo: 'WP-1234',
    permitNo: 'YP-118',
    seats: 6,
    operatorId: 'op-1',
    retired: false,
  }

  it('a jeep may stay with a suspended operator but not join one', () => {
    expect(() => checkVehicleEdit(facts, edit)).not.toThrow()
    expect(() => checkVehicleEdit(facts, { ...edit, operatorId: 'op-2' })).toThrow(
      field('operatorId'),
    )
  })

  it('a jeep that an approved driver uses cannot be retired, and the message names them', () => {
    const retire = { ...edit, retired: true }
    expect(() => checkVehicleEdit({ ...facts, approvedDrivers: ['Nuwan'] }, retire)).toThrow(
      /used by Nuwan/,
    )
    expect(() => checkVehicleEdit(facts, retire)).not.toThrow()
  })

  it('refuses an old version', () => {
    expect(() => checkVehicleEdit({ ...facts, version: 2 }, edit)).toThrow(status(409))
  })
})

it('an operator needs an owner with a driver account', () => {
  const edit = updateOperatorRequestSchema.parse({
    version: 1,
    name: ' Yala Trails ',
    permitNo: 'op 0001',
    status: 'active',
    ownerPhone: '077 123 4567',
  })
  expect(edit).toMatchObject({
    name: 'Yala Trails',
    permitNo: 'OP0001',
    ownerPhone: '+94771234567',
  })
  const facts = { ...edit, ownerUserId: 'u1', chosenOwner: null }
  expect(() => checkOperatorEdit(facts, edit)).toThrow(field('ownerPhone'))
  expect(checkOperatorEdit({ ...facts, chosenOwner: { userId: 'u2' } }, edit)).toEqual({
    userId: 'u2',
  })
})

it('the forms and the API refuse the same bad values', () => {
  const bad = updateDriverRequestSchema.safeParse({ ...driverEdit, phone: '123', fullName: ' ' })
  expect(bad.error?.issues.map((issue) => issue.path[0])).toEqual(['fullName', 'phone'])
  expect(updateVehicleRequestSchema.safeParse({ seats: '13' }).success).toBe(false)
})

it('difference: only changed fields, or null', () => {
  expect(difference({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual({
    oldValue: { b: 2 },
    newValue: { b: 3 },
  })
  expect(difference({ a: null }, { a: null })).toBeNull()
})

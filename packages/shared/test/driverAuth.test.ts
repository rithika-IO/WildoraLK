import { describe, expect, it } from 'vitest'
import { driverCodeVerifySchema, driverRegisterRequestSchema } from '../src/index.ts'

const valid = {
  fullName: '  Nuwan Bandara ',
  phone: '077 123 4567',
  licenceNo: 'dwc 2026/0042',
  jeepPermitNo: 'yp-118',
}

describe('driverRegisterRequestSchema', () => {
  it('normalises every field to the stored format', () => {
    expect(driverRegisterRequestSchema.parse(valid)).toEqual({
      fullName: 'Nuwan Bandara',
      phone: '+94771234567',
      licenceNo: 'DWC2026/0042',
      jeepPermitNo: 'YP-118',
    })
  })

  it('reports each bad field by name, so the form can highlight it (D-01b)', () => {
    const result = driverRegisterRequestSchema.safeParse({
      fullName: '',
      phone: '011 234 5678',
      licenceNo: 'DL#1',
      jeepPermitNo: '',
    })
    expect(result.success).toBe(false)
    const paths = result.error?.issues.map((issue) => issue.path.join('.'))
    expect(paths).toEqual(
      expect.arrayContaining(['fullName', 'phone', 'licenceNo', 'jeepPermitNo']),
    )
  })
})

describe('driverCodeVerifySchema', () => {
  it('accepts exactly six digits', () => {
    expect(driverCodeVerifySchema.safeParse({ phone: '0771234567', code: '012345' }).success).toBe(
      true,
    )
    for (const code of ['12345', '1234567', '12a456', '']) {
      expect(driverCodeVerifySchema.safeParse({ phone: '0771234567', code }).success).toBe(false)
    }
  })
})

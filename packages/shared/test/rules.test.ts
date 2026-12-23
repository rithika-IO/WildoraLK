import { describe, expect, it } from 'vitest'
import { reviewRuleEdits, type ParkRules } from '../src/index.ts'

const rules: ParkRules = {
  version: 7,
  settings: {
    sightingExpiryMinutes: 45,
    outOfTurnMetres: 200,
    pointsPerRuleBreak: 10,
    appealWindowDays: 7,
    sessionCapacity: 30,
  },
  species: [
    {
      speciesRuleId: '00000000-0000-4000-8000-000000000501',
      species: 'Leopard',
      defaultCap: 5,
      viewMinutes: 10,
    },
  ],
  zones: [
    { zoneId: '00000000-0000-4000-8000-000000000402', name: 'Block 1 coast', speedLimit: 25 },
  ],
  lastSaved: null,
}

describe('reviewRuleEdits (A-04 form)', () => {
  it('lists changes and builds the request, without altering the loaded rules', () => {
    const review = reviewRuleEdits(rules, {
      'species.0.defaultCap': '4',
      'zones.0.speedLimit': ' 20 ',
      'settings.appealWindowDays': '14',
    })
    expect(review.edits.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['Leopard: jeeps at a time', 5, '4'],
      ['Block 1 coast: speed limit', 25, '20'],
      ['Appeal window', 7, '14'],
    ])
    expect(review.request).toMatchObject({
      version: 7,
      species: [{ defaultCap: 4, viewMinutes: 10 }],
      zones: [{ speedLimit: 20 }],
      settings: { appealWindowDays: 14, sessionCapacity: 30 },
    })
    expect(rules.species[0]?.defaultCap).toBe(5)
  })

  it('typing the original value back is not a change', () => {
    expect(reviewRuleEdits(rules, { 'species.0.defaultCap': '5' }).edits).toEqual([])
  })

  it('TC106: 0, an empty box, a decimal and text give an error and no request', () => {
    for (const text of ['0', '', '4.5', 'four', '-1', '11']) {
      const review = reviewRuleEdits(rules, { 'species.0.defaultCap': text })
      expect(review.request).toBeNull()
      expect(review.errors).toEqual({
        'species.0.defaultCap': 'Enter a whole number from 1 to 10 jeeps.',
      })
      expect(review.edits).toHaveLength(1)
    }
  })
})

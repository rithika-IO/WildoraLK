import { z } from 'zod'
import { fieldErrorsFromZod } from '../forms.ts'

// US18: park rules and caps (A-04). Every limit is written ONCE, here. The API validation, the
// admin form (label, unit, help, min, max), the "unsaved changes" panel and the audit log all
// read it, so they cannot disagree.

interface RuleInfo {
  name: string
  help: string
  unit: string
  min: number
  max: number
}

export const RULE_GROUPS = [
  'Sighting queue',
  'Driving rules',
  'Conduct score',
  'Park sessions',
] as const
export type RuleGroup = (typeof RULE_GROUPS)[number]

/** Rules with one value for the whole park. */
export const PARK_SETTINGS = {
  sightingExpiryMinutes: {
    group: 'Sighting queue',
    name: 'Sighting expiry',
    help: 'Remove a sighting if nobody confirms it in this time.',
    unit: 'minutes',
    min: 10,
    max: 180,
  },
  outOfTurnMetres: {
    group: 'Driving rules',
    name: 'Out-of-turn distance',
    help: 'Alert when a jeep without a turn comes this close to a sighting.',
    unit: 'metres',
    min: 50,
    max: 1000,
  },
  pointsPerRuleBreak: {
    group: 'Conduct score',
    name: 'Points per confirmed rule break',
    help: "Taken off the driver's conduct score, which starts at 100.",
    unit: 'points',
    min: 1,
    max: 50,
  },
  appealWindowDays: {
    group: 'Conduct score',
    name: 'Appeal window',
    help: 'How long a driver has to appeal a rule break.',
    unit: 'days',
    min: 1,
    max: 30,
  },
  sessionCapacity: {
    group: 'Park sessions',
    name: 'Jeeps per session',
    help: 'Changes sessions that have not started. Existing bookings are always kept.',
    unit: 'jeeps',
    min: 1,
    max: 500,
  },
} as const satisfies Record<string, RuleInfo & { group: RuleGroup }>

export type ParkSettingKey = keyof typeof PARK_SETTINGS
const SETTING_KEYS = Object.keys(PARK_SETTINGS) as ParkSettingKey[]

/** Rules set for each species. */
export const SPECIES_RULES = {
  defaultCap: {
    name: 'jeeps at a time',
    help: 'Most jeeps that may view the animal at the same time.',
    unit: 'jeeps',
    min: 1,
    max: 10,
  },
  viewMinutes: {
    name: 'turn length',
    help: 'How long each jeep may stay at the sighting.',
    unit: 'minutes',
    min: 1,
    max: 30,
  },
} as const satisfies Record<string, RuleInfo>

export const SPEED_LIMIT: RuleInfo = {
  name: 'speed limit',
  help: 'Alert when a jeep on these roads goes faster than this.',
  unit: 'km/h',
  min: 5,
  max: 80,
}

/** A whole number inside the rule's range, with a message an admin can act on (TC106). */
function ruleValue({ min, max, unit }: RuleInfo) {
  const message = `Enter a whole number from ${min} to ${max} ${unit}.`
  return z.number(message).int(message).min(min, message).max(max, message)
}

const settingsSchema = z.object({
  sightingExpiryMinutes: ruleValue(PARK_SETTINGS.sightingExpiryMinutes),
  outOfTurnMetres: ruleValue(PARK_SETTINGS.outOfTurnMetres),
  pointsPerRuleBreak: ruleValue(PARK_SETTINGS.pointsPerRuleBreak),
  appealWindowDays: ruleValue(PARK_SETTINGS.appealWindowDays),
  sessionCapacity: ruleValue(PARK_SETTINGS.sessionCapacity),
} satisfies Record<ParkSettingKey, z.ZodNumber>)

export type ParkSettings = z.infer<typeof settingsSchema>

const speciesValues = {
  speciesRuleId: z.uuid(),
  defaultCap: ruleValue(SPECIES_RULES.defaultCap),
  viewMinutes: ruleValue(SPECIES_RULES.viewMinutes),
}
const zoneValues = { zoneId: z.uuid(), speedLimit: ruleValue(SPEED_LIMIT) }

export const ruleChangeSchema = z.object({
  name: z.string().meta({ example: 'Leopard: jeeps at a time' }),
  unit: z.string(),
  from: z.number(),
  to: z.number(),
})

export type RuleChange = z.infer<typeof ruleChangeSchema>

/** GET /api/v1/admin/rules */
export const parkRulesSchema = z
  .object({
    /** Goes up by one with every saved change. The park pack (US08) carries the same number. */
    version: z.number().int(),
    settings: settingsSchema,
    species: z.array(z.object({ ...speciesValues, species: z.string() })),
    zones: z.array(z.object({ ...zoneValues, name: z.string() })),
    lastSaved: z
      .object({
        at: z.iso.datetime(),
        by: z.string().nullable(),
        changes: z.array(ruleChangeSchema),
      })
      .nullable(),
  })
  .meta({ id: 'ParkRules' })

export type ParkRules = z.infer<typeof parkRulesSchema>

/** PUT /api/v1/admin/rules. `version` is the one the admin was editing. */
export const updateRulesRequestSchema = z
  .object({
    version: z.number().int(),
    settings: settingsSchema,
    species: z.array(z.object(speciesValues)).max(200),
    zones: z.array(z.object(zoneValues)).max(200),
  })
  .meta({ id: 'UpdateRulesRequest' })

export type UpdateRulesRequest = z.infer<typeof updateRulesRequestSchema>

export interface RuleField extends RuleInfo {
  /** Where the value sits in the request, e.g. "species.0.defaultCap". Matches error paths. */
  path: string
  group: RuleGroup
  value: number
}

/** All rules as one flat list, in the order they are shown. */
export function listRuleFields(rules: Pick<ParkRules, 'settings' | 'species' | 'zones'>) {
  const fields: RuleField[] = []
  rules.species.forEach((row, index) => {
    for (const key of ['defaultCap', 'viewMinutes'] as const) {
      fields.push({
        ...SPECIES_RULES[key],
        name: `${row.species}: ${SPECIES_RULES[key].name}`,
        path: `species.${index}.${key}`,
        group: 'Sighting queue',
        value: row[key],
      })
    }
  })
  rules.zones.forEach((row, index) => {
    fields.push({
      ...SPEED_LIMIT,
      name: `${row.name}: ${SPEED_LIMIT.name}`,
      path: `zones.${index}.speedLimit`,
      group: 'Driving rules',
      value: row.speedLimit,
    })
  })
  for (const key of SETTING_KEYS) {
    fields.push({ ...PARK_SETTINGS[key], path: `settings.${key}`, value: rules.settings[key] })
  }
  return fields
}

export interface RuleEdit {
  path: string
  name: string
  unit: string
  from: number
  /** What the admin typed. It may be invalid; then `errors` has a message for this path. */
  to: string
}

/**
 * Turns what an admin has typed (text, keyed by rule path) into the list for the "Unsaved
 * changes" panel, any errors, and the request to send. It uses the same schema as the API, so
 * the form can never accept a value that the server refuses.
 */
export function reviewRuleEdits(rules: ParkRules, typed: Partial<Record<string, string>>) {
  const request = {
    version: rules.version,
    settings: { ...rules.settings },
    species: rules.species.map(({ species: _name, ...row }) => row),
    zones: rules.zones.map(({ name: _name, ...row }) => row),
  }
  const edits: RuleEdit[] = []
  for (const field of listRuleFields(rules)) {
    const text = typed[field.path]?.trim()
    // An empty box or "4.5" becomes NaN, which the schema refuses with the rule's own message.
    const value = text === undefined ? field.value : /^\d+$/.test(text) ? Number(text) : Number.NaN
    if (value === field.value) continue
    edits.push({
      path: field.path,
      name: field.name,
      unit: field.unit,
      from: field.value,
      to: text ?? '',
    })
    const [group, a = '', b = ''] = field.path.split('.')
    const row: Record<string, unknown> | undefined =
      group === 'settings'
        ? request.settings
        : (group === 'species' ? request.species : request.zones)[Number(a)]
    if (row) row[group === 'settings' ? a : b] = value
  }
  const checked = updateRulesRequestSchema.safeParse(request)
  return {
    edits,
    request: checked.success ? checked.data : null,
    errors: checked.success ? {} : fieldErrorsFromZod(checked.error),
  }
}

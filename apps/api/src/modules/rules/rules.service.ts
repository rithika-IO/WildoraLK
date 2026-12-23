import {
  listRuleFields,
  type ParkRules,
  type RuleChange,
  type UpdateRulesRequest,
} from '@wildoralk/shared'
import type { Logger } from 'pino'
import { conflict } from '../../lib/errors.ts'
import type { CurrentRules, RulesRepository, RulesUpdate } from './rules.repository.ts'

export interface RulesServiceDeps {
  rules: RulesRepository
  logger: Logger
  now?: () => Date
}

/**
 * Works out what a save changes. Pure (no database), so it is easy to test. Species and zones
 * are matched by id, never by their position in the list.
 */
export function planUpdate(current: CurrentRules, request: UpdateRulesRequest): RulesUpdate | null {
  if (request.version !== current.version) {
    throw conflict('Someone else saved new rules while you were editing. Reload to see them.')
  }
  const species = new Map(request.species.map((row) => [row.speciesRuleId, row]))
  const zones = new Map(request.zones.map((row) => [row.zoneId, row]))
  const complete =
    species.size === current.species.length &&
    zones.size === current.zones.length &&
    current.species.every((row) => species.has(row.speciesRuleId)) &&
    current.zones.every((row) => zones.has(row.zoneId))
  if (!complete) throw conflict('The list of species or zones has changed. Reload and try again.')

  const next: CurrentRules = {
    version: current.version,
    settings: request.settings,
    species: current.species.map((row) => ({ ...row, ...species.get(row.speciesRuleId) })),
    zones: current.zones.map((row) => ({ ...row, ...zones.get(row.zoneId) })),
  }
  const after = listRuleFields(next)
  const changes: RuleChange[] = listRuleFields(current).flatMap((field, index) => {
    const to = after[index]?.value ?? field.value
    return to === field.value ? [] : [{ name: field.name, unit: field.unit, from: field.value, to }]
  })
  return changes.length === 0 ? null : { next, changes }
}

export function createRulesService({ rules, logger, now = () => new Date() }: RulesServiceDeps) {
  return {
    get: (): Promise<ParkRules> => rules.find(),

    async update(adminId: string, request: UpdateRulesRequest): Promise<ParkRules> {
      await rules.update(adminId, now(), (current) => planUpdate(current, request))
      logger.info({ adminId, fromVersion: request.version }, 'Park rules saved')
      return rules.find()
    },
  }
}

export type RulesService = ReturnType<typeof createRulesService>

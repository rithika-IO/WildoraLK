import {
  colomboDate,
  ruleChangeSchema,
  SESSION_SLOTS,
  sessionStartsAt,
  type ParkRules,
  type RuleChange,
} from '@wildoralk/shared'
import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { Database } from '../../db/client.ts'
import {
  auditLogs,
  parkSettings,
  safariSessions,
  speciesRules,
  speedZones,
  users,
} from '../../db/schema/index.ts'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
export type CurrentRules = Omit<ParkRules, 'lastSaved'>

/** What the service decided to store. */
export interface RulesUpdate {
  next: CurrentRules
  changes: RuleChange[]
}

const RULES_UPDATED = 'rules.updated'
const savedChanges = z.object({ changes: z.array(ruleChangeSchema) })

async function readRules(db: Database | Transaction): Promise<CurrentRules> {
  const [row] = await db.select().from(parkSettings)
  if (!row) throw new Error('park_settings is empty: run npm run db:migrate')
  const { version, sightingExpiryMinutes, outOfTurnMetres } = row
  const { pointsPerRuleBreak, appealWindowDays, sessionCapacity } = row
  const settings = {
    sightingExpiryMinutes,
    outOfTurnMetres,
    pointsPerRuleBreak,
    appealWindowDays,
    sessionCapacity,
  }
  const species = await db
    .select({
      speciesRuleId: speciesRules.speciesRuleId,
      species: speciesRules.species,
      defaultCap: speciesRules.defaultCap,
      viewMinutes: speciesRules.viewMinutes,
    })
    .from(speciesRules)
    .orderBy(asc(speciesRules.species))
  const zones = await db.select().from(speedZones).orderBy(asc(speedZones.name))
  return { version, settings, species, zones }
}

/**
 * Gives sessions that have not started the new capacity. Only sessions still on the OLD value
 * change, so one that was set individually keeps its own. Bookings are never removed: if the
 * new capacity is below what is booked, the session simply shows 0 places left.
 */
async function applyCapacity(tx: Transaction, from: number, to: number, at: Date) {
  const today = colomboDate(at)
  const laterToday = SESSION_SLOTS.filter((slot) => sessionStartsAt(today, slot) > at)
  await tx
    .update(safariSessions)
    .set({ capacity: to })
    .where(
      and(
        eq(safariSessions.capacity, from),
        or(
          gt(safariSessions.date, today),
          and(eq(safariSessions.date, today), inArray(safariSessions.slot, laterToday)),
        ),
      ),
    )
}

/** Database access for park rules (US18). */
export function createRulesRepository(db: Database) {
  return {
    async find(): Promise<ParkRules> {
      const rules = await readRules(db)
      const [last] = await db
        .select({ at: auditLogs.createdAt, by: users.fullName, newValue: auditLogs.newValue })
        .from(auditLogs)
        .leftJoin(users, eq(users.userId, auditLogs.actorId))
        .where(eq(auditLogs.action, RULES_UPDATED))
        .orderBy(desc(auditLogs.logId))
        .limit(1)
      const saved = savedChanges.safeParse(last?.newValue)
      return {
        ...rules,
        lastSaved:
          last && saved.success
            ? { at: last.at.toISOString(), by: last.by, changes: saved.data.changes }
            : null,
      }
    },

    /**
     * Reads the rules with the settings row locked, lets `decide` work out the changes, and
     * stores everything in one transaction: values, version, session capacity and audit entry.
     * The lock makes a second admin who saves at the same moment wait, and then see the new
     * version. `decide` returns null when there is nothing to save, or throws to refuse.
     */
    async update(
      adminId: string,
      at: Date,
      decide: (current: CurrentRules) => RulesUpdate | null,
    ): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.select({ id: parkSettings.settingsId }).from(parkSettings).for('update')
        const current = await readRules(tx)
        const update = decide(current)
        if (!update) return
        const { next, changes } = update

        await tx
          .update(parkSettings)
          .set({ ...next.settings, version: sql`${parkSettings.version} + 1` })
          .where(eq(parkSettings.version, current.version))
        for (const [index, row] of next.species.entries()) {
          const { defaultCap, viewMinutes, speciesRuleId } = row
          const before = current.species[index]
          if (before?.defaultCap === defaultCap && before.viewMinutes === viewMinutes) continue
          await tx
            .update(speciesRules)
            .set({ defaultCap, viewMinutes })
            .where(eq(speciesRules.speciesRuleId, speciesRuleId))
        }
        for (const [index, { zoneId, speedLimit }] of next.zones.entries()) {
          if (current.zones[index]?.speedLimit === speedLimit) continue
          await tx.update(speedZones).set({ speedLimit }).where(eq(speedZones.zoneId, zoneId))
        }
        const { sessionCapacity } = current.settings
        if (next.settings.sessionCapacity !== sessionCapacity) {
          await applyCapacity(tx, sessionCapacity, next.settings.sessionCapacity, at)
        }
        await tx.insert(auditLogs).values({
          actorId: adminId,
          action: RULES_UPDATED,
          targetTable: 'park_settings',
          oldValue: { version: current.version },
          newValue: { version: current.version + 1, changes },
        })
      })
    },
  }
}

export type RulesRepository = ReturnType<typeof createRulesRepository>

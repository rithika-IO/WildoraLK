import {
  colomboDate,
  type Jeep,
  type LicenceDecision,
  type LicenceDetail,
  type LicenceQueuePage,
  type LicenceQueueQuery,
  type LicenceStatus,
  type OperatorOption,
} from '@wildoralk/shared'
import type { Logger } from 'pino'
import { uniqueViolation } from '../../db/errors.ts'
import { AppError, conflict, notFound } from '../../lib/errors.ts'
import type { SmsSender } from '../../lib/sms.ts'
import { JeepChangedError, type LicencesRepository, type NewJeep } from './licences.repository.ts'

export interface LicencesServiceDeps {
  licences: LicencesRepository
  sms: SmsSender
  logger: Logger
  now?: () => Date
}

/**
 * The licence life cycle as a table: which status each decision needs, and where it leads.
 * Anything not listed is impossible, e.g. approving a rejected driver (they must resubmit).
 */
const TRANSITIONS: Record<
  LicenceDecision['decision'],
  { from: LicenceStatus; to: LicenceStatus; auditAction: string }
> = {
  approve: { from: 'pending', to: 'approved', auditAction: 'licence.approved' },
  reject: { from: 'pending', to: 'rejected', auditAction: 'licence.rejected' },
  suspend: { from: 'approved', to: 'suspended', auditAction: 'licence.suspended' },
  reinstate: { from: 'suspended', to: 'approved', auditAction: 'licence.reinstated' },
}

function smsFor(decision: LicenceDecision, cancelledBookings: number): string {
  switch (decision.decision) {
    case 'approve':
      return 'WildoraLK: your driver licence is approved. Open the app to get started.'
    case 'reject':
      return `WildoraLK: your application was not approved. Reason: ${decision.reason} Open the app to correct your details and send them again.`
    case 'suspend':
      return `WildoraLK: your driver account is suspended. Reason: ${decision.reason}${
        cancelledBookings > 0 ? ` Your future bookings (${cancelledBookings}) were cancelled.` : ''
      }`
    case 'reinstate':
      return 'WildoraLK: your driver account is active again.'
  }
}

export function createLicencesService(deps: LicencesServiceDeps) {
  const { licences, sms, logger } = deps
  const now = deps.now ?? (() => new Date())

  async function detail(driverId: string): Promise<LicenceDetail> {
    const record = await licences.findRecord(driverId)
    if (!record) throw notFound('Driver not found.')
    const [matchingJeep, history] = await Promise.all([
      record.jeepPermitNo ? licences.findJeepByPermit(record.jeepPermitNo) : null,
      licences.findHistory(driverId),
    ])
    return { ...record, matchingJeep, history }
  }

  /** The admin ticked "not expired", but dates are something the server can check itself. */
  function assertNotExpired(expiry: string) {
    if (expiry < colomboDate(now())) {
      const message = 'This licence has expired.'
      throw new AppError(400, 'VALIDATION_FAILED', message, [{ path: 'licenceExpiry', message }])
    }
  }

  return {
    detail,

    async queue(query: LicenceQueueQuery): Promise<LicenceQueuePage> {
      const [page, counts] = await Promise.all([licences.findPage(query), licences.countByStatus()])
      return { ...page, page: query.page, limit: query.limit, counts }
    },

    listOperators: (): Promise<OperatorOption[]> => licences.listOperators(),

    async decide(
      adminId: string,
      driverId: string,
      decision: LicenceDecision,
    ): Promise<LicenceDetail> {
      const record = await licences.findRecord(driverId)
      if (!record) throw notFound('Driver not found.')

      const { from, to, auditAction } = TRANSITIONS[decision.decision]
      if (record.licenceStatus !== from) {
        throw conflict(
          `This licence is now ${record.licenceStatus}, so that decision no longer applies. Reload to see the latest.`,
        )
      }

      if ('licenceExpiry' in decision) assertNotExpired(decision.licenceExpiry)

      let link: { vehicleId: string; operatorId: string | null } | undefined
      if (decision.decision === 'approve') {
        // The server finds the jeep itself instead of trusting an id from the browser.
        const permitNo = decision.reviewed.jeepPermitNo
        const jeep = permitNo ? await licences.findJeepByPermit(permitNo) : null
        if (!jeep) {
          throw conflict('No registered jeep has this permit number. Register the jeep first.')
        }
        if (jeep.retired) throw conflict('The jeep with this permit number is retired.')
        link = { vehicleId: jeep.vehicleId, operatorId: jeep.operator?.operatorId ?? null }
      }

      const saved = await licences
        .saveDecision({
          driverId,
          adminId,
          at: now(),
          expected: { status: from, ...decision.reviewed },
          next: {
            status: to,
            reason: 'reason' in decision ? decision.reason : null,
            ...('licenceExpiry' in decision && { licenceExpiry: decision.licenceExpiry }),
            ...(link && { link }),
          },
          auditAction,
        })
        .catch((error: unknown) => {
          if (error instanceof JeepChangedError) return null
          throw error
        })
      if (!saved) {
        throw conflict('This request changed while you were reviewing it. Reload and check again.')
      }
      logger.info({ driverId, adminId, action: auditAction }, 'Licence decision saved')

      // US01 criterion 3: tell the driver. The decision is already saved, so a failed text
      // must not turn into an error for the admin; the app shows the result anyway (D-03).
      if (record.phone) {
        await sms
          .send(record.phone, smsFor(decision, saved.cancelledBookings))
          .catch((err: unknown) => logger.error({ err, driverId }, 'Decision SMS failed'))
      }
      return detail(driverId)
    },

    async registerJeep(adminId: string, jeep: NewJeep): Promise<Jeep> {
      if (jeep.operatorId) {
        const options = await licences.listOperators()
        if (!options.some((option) => option.operatorId === jeep.operatorId)) {
          const message = 'Choose an operator from the list.'
          throw new AppError(400, 'VALIDATION_FAILED', message, [{ path: 'operatorId', message }])
        }
      }
      try {
        await licences.createJeep(jeep, adminId)
      } catch (error) {
        const constraint = uniqueViolation(error)
        if (constraint === 'vehicles_reg_no_unique') {
          throw conflict('A jeep with this registration number is already registered.')
        }
        if (constraint === 'vehicles_permit_no_unique') {
          throw conflict('A jeep with this permit number is already registered.')
        }
        throw error
      }
      const created = await licences.findJeepByPermit(jeep.permitNo)
      if (!created) throw new Error('The new jeep could not be read back')
      return created
    },
  }
}

export type LicencesService = ReturnType<typeof createLicencesService>

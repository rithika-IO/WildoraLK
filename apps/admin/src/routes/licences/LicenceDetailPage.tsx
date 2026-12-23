import { formatSriLankanMobile, messageFor, type LicenceDetail } from '@wildoralk/shared'
import { Banner } from '@wildoralk/ui'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useLicenceDetail } from '../../hooks/useLicences.ts'
import { ApproveForm } from './ApproveForm.tsx'
import { actionLabel, formatDateTime } from './labels.ts'
import { ReasonForm } from './ReasonForm.tsx'
import { RegisterJeepForm } from './RegisterJeepForm.tsx'
import { ReinstateForm } from './ReinstateForm.tsx'
import { StatusChip } from './StatusChip.tsx'

/** A-03: everything needed to decide, the decision itself, and what happened before. */
export function LicenceDetailPage() {
  const { driverId = '' } = useParams()
  const { data, error, isPending } = useLicenceDetail(driverId)

  return (
    <div className="space-y-6">
      <Link to="/licences" className="inline-block text-forest-700 underline">
        Back to licence requests
      </Link>
      {isPending ? <p className="text-ink-muted">Loading...</p> : null}
      {error ? <Banner tone="error" message={messageFor(error)} /> : null}
      {data ? <Detail licence={data} /> : null}
    </div>
  )
}

function Detail({ licence }: { licence: LicenceDetail }) {
  const jeep = licence.matchingJeep
  // Changing any of these gives the forms a new key, which clears ticks made for old details.
  const version = [licence.licenceStatus, licence.licenceNo, licence.jeepPermitNo].join('|')

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-forest-900">{licence.fullName}</h1>
        <StatusChip status={licence.licenceStatus} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-6">
          <Card title="Driver details">
            <dl className="space-y-3">
              <Row
                label="Phone"
                value={licence.phone ? formatSriLankanMobile(licence.phone) : 'None'}
              />
              <Row label="DWC licence" value={licence.licenceNo} />
              <Row label="Licence expiry" value={licence.licenceExpiry ?? 'Not recorded yet'} />
              <Row label="Jeep permit" value={licence.jeepPermitNo ?? 'Not given'} />
              <Row label="Submitted" value={formatDateTime(licence.submittedAt)} />
              {licence.decidedAt ? (
                <Row
                  label="Last decision"
                  value={`${formatDateTime(licence.decidedAt)} by ${licence.decidedBy ?? 'a former admin'}`}
                />
              ) : null}
              {licence.statusReason ? <Row label="Reason" value={licence.statusReason} /> : null}
            </dl>
          </Card>

          <Card title="Jeep with this permit number">
            {jeep ? (
              <dl className="space-y-3">
                <Row label="Registration" value={jeep.regNo} />
                <Row label="Seats" value={String(jeep.seats)} />
                <Row
                  label="Operator"
                  value={
                    jeep.operator
                      ? `${jeep.operator.name} (${jeep.operator.status})`
                      : 'Independent driver'
                  }
                />
              </dl>
            ) : (
              <RegisterJeepForm key={licence.jeepPermitNo} permitNo={licence.jeepPermitNo} />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {licence.licenceStatus === 'pending' ? (
            <>
              <Card title="Approve">
                <ApproveForm key={version} licence={licence} />
              </Card>
              <Card title="Reject">
                <ReasonForm key={version} licence={licence} decision="reject" />
              </Card>
            </>
          ) : null}
          {licence.licenceStatus === 'approved' ? (
            <Card title="Suspend">
              <ReasonForm key={version} licence={licence} decision="suspend" />
            </Card>
          ) : null}
          {licence.licenceStatus === 'suspended' ? (
            <Card title="Reinstate">
              <ReinstateForm key={version} licence={licence} />
            </Card>
          ) : null}
          {licence.licenceStatus === 'rejected' ? (
            <Banner
              tone="info"
              message="Waiting for the driver to correct their details. They return to the pending list when they send them again."
            />
          ) : null}

          <Card title="History">
            {licence.history.length === 0 ? (
              <p className="text-ink-muted">No decisions yet.</p>
            ) : (
              <ol className="space-y-4">
                {licence.history.map((entry) => (
                  <li
                    key={`${entry.at}-${entry.action}`}
                    className="border-l-4 border-sand-300 pl-4"
                  >
                    <p className="font-medium">{actionLabel(entry.action)}</p>
                    <p className="text-sm text-ink-muted">
                      {formatDateTime(entry.at)}, {entry.actorName ?? 'unknown user'}
                    </p>
                    {entry.reason ? <p className="mt-1 text-sm">{entry.reason}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-6 shadow-card">
      <h2 className="mb-4 font-display text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="shrink-0 text-ink-muted">{label}</dt>
      <dd className="text-right font-medium break-words">{value}</dd>
    </div>
  )
}

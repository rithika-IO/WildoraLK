import {
  colomboDate,
  LICENCE_CHECKS,
  type LicenceCheck,
  type LicenceDetail,
} from '@wildoralk/shared'
import { Banner, Button, TextField } from '@wildoralk/ui'
import { useState, type FormEvent } from 'react'
import { useDecisionForm } from './useDecisionForm.ts'

const CHECK_KEYS = Object.keys(LICENCE_CHECKS) as LicenceCheck[]

/** Approve stays disabled until all four checks are ticked (A-03). The API checks them again. */
export function ApproveForm({ licence }: { licence: LicenceDetail }) {
  const { submit, errors, banner, saving } = useDecisionForm(licence)
  const [ticked, setTicked] = useState<Partial<Record<LicenceCheck, boolean>>>({})
  const [licenceExpiry, setLicenceExpiry] = useState(licence.licenceExpiry ?? '')
  const jeepMissing = licence.matchingJeep === null
  const ready = CHECK_KEYS.every((key) => ticked[key]) && licenceExpiry !== '' && !jeepMissing

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit({ decision: 'approve', licenceExpiry, checks: ticked })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField
        label="Licence expiry date"
        hint="As printed on the DWC licence."
        type="date"
        min={colomboDate()}
        value={licenceExpiry}
        error={errors.licenceExpiry}
        onChange={(event) => setLicenceExpiry(event.target.value)}
      />
      <fieldset className="space-y-3">
        <legend className="mb-2 font-medium">Checks</legend>
        {CHECK_KEYS.map((key) => {
          const blocked = key === 'permitMatchesJeep' && jeepMissing
          return (
            <label key={key} className={`flex gap-3 ${blocked ? 'text-ink-muted' : ''}`}>
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-forest-700"
                checked={ticked[key] ?? false}
                disabled={blocked}
                onChange={(event) => setTicked({ ...ticked, [key]: event.target.checked })}
              />
              <span>
                {LICENCE_CHECKS[key]}
                {blocked ? <span className="block text-sm">Register the jeep first.</span> : null}
              </span>
            </label>
          )
        })}
      </fieldset>
      <Button type="submit" disabled={!ready} loading={saving}>
        Approve licence
      </Button>
      {ready ? null : (
        <p className="text-center text-sm text-ink-muted">
          Enter the expiry date and complete all four checks to approve.
        </p>
      )}
    </form>
  )
}

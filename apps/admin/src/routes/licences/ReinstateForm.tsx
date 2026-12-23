import { colomboDate, type LicenceDetail } from '@wildoralk/shared'
import { Banner, Button, TextField } from '@wildoralk/ui'
import { useState, type FormEvent } from 'react'
import { useDecisionForm } from './useDecisionForm.ts'

/** Ends a suspension. The expiry date is confirmed again: it may have passed meanwhile. */
export function ReinstateForm({ licence }: { licence: LicenceDetail }) {
  const { submit, errors, banner, saving } = useDecisionForm(licence)
  const [licenceExpiry, setLicenceExpiry] = useState(licence.licenceExpiry ?? '')

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit({ decision: 'reinstate', licenceExpiry })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField
        label="Licence expiry date"
        hint="Check it is still valid. The driver gets access back at once."
        type="date"
        min={colomboDate()}
        value={licenceExpiry}
        error={errors.licenceExpiry}
        onChange={(event) => setLicenceExpiry(event.target.value)}
      />
      <Button type="submit" loading={saving}>
        Reinstate driver
      </Button>
    </form>
  )
}

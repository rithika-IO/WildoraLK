import type { LicenceDetail } from '@wildoralk/shared'
import { Banner, Button, TextAreaField } from '@wildoralk/ui'
import { useState, type FormEvent } from 'react'
import { useDecisionForm } from './useDecisionForm.ts'

const COPY = {
  reject: {
    hint: 'Sent to the driver by text message. Say what they need to correct.',
    button: 'Reject request',
  },
  suspend: {
    hint: 'Sent to the driver by text message. They lose access at once and their future bookings are cancelled.',
    button: 'Suspend driver',
  },
}

interface ReasonFormProps {
  licence: LicenceDetail
  decision: 'reject' | 'suspend'
}

export function ReasonForm({ licence, decision }: ReasonFormProps) {
  const { submit, errors, banner, saving } = useDecisionForm(licence)
  const [reason, setReason] = useState('')

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit({ decision, reason })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextAreaField
        label="Reason"
        hint={COPY[decision].hint}
        value={reason}
        error={errors.reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <Button type="submit" variant="danger" loading={saving}>
        {COPY[decision].button}
      </Button>
    </form>
  )
}

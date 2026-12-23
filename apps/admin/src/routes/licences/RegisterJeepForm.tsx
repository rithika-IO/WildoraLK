import {
  ApiError,
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  messageFor,
  registerJeepRequestSchema,
  type FieldErrors,
} from '@wildoralk/shared'
import { Banner, Button, SelectField, TextField } from '@wildoralk/ui'
import { useState, type FormEvent } from 'react'
import { useOperators, useRegisterJeep } from '../../hooks/useLicences.ts'

/** Shown when no registered jeep has the driver's permit number, so approval is not possible. */
export function RegisterJeepForm({ permitNo }: { permitNo: string | null }) {
  const operators = useOperators()
  const mutation = useRegisterJeep()
  const [form, setForm] = useState({ regNo: '', seats: '6', operatorId: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)

  if (!permitNo) return <p className="text-ink-muted">The driver gave no permit number.</p>

  const field = (name: keyof typeof form) => ({
    value: form[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [name]: event.target.value })),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBanner(null)
    setErrors({})
    const parsed = registerJeepRequestSchema.safeParse({
      ...form,
      permitNo,
      operatorId: form.operatorId || null,
    })
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    mutation.mutate(parsed.data, {
      onError: (error) => {
        if (error instanceof ApiError && error.fields.length > 0) {
          setErrors(fieldErrorsFromApi(error))
        } else {
          setBanner(messageFor(error))
        }
      },
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <p className="text-ink-muted">
        No registered jeep has permit <strong>{permitNo}</strong>. If the permit is genuine,
        register the jeep here. If not, reject the request.
      </p>
      {banner ? <Banner tone="error" message={banner} /> : null}
      {operators.error ? <Banner tone="error" message={messageFor(operators.error)} /> : null}
      <TextField label="Registration number" {...field('regNo')} />
      <TextField label="Seats" type="number" min={1} max={12} {...field('seats')} />
      <SelectField label="Operator" {...field('operatorId')}>
        <option value="">Independent driver (no operator)</option>
        {operators.data?.map((operator) => (
          <option key={operator.operatorId} value={operator.operatorId}>
            {operator.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" variant="secondary" loading={mutation.isPending}>
        Register jeep
      </Button>
    </form>
  )
}

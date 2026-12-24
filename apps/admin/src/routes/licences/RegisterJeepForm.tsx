import { registerJeepRequestSchema } from '@wildoralk/shared'
import { Banner, Button, SelectField, TextField } from '@wildoralk/ui'
import { OperatorOptions } from '../../components/OperatorOptions.tsx'
import { useRegisterJeep } from '../../hooks/useLicences.ts'
import { useSchemaForm } from '../../hooks/useSchemaForm.ts'

/** Shown when no registered jeep has the driver's permit number, so approval is not possible. */
export function RegisterJeepForm({ permitNo }: { permitNo: string | null }) {
  const register = useRegisterJeep()
  const { field, onSubmit, banner, saving } = useSchemaForm({
    initial: { regNo: '', seats: '6', operatorId: '' },
    schema: registerJeepRequestSchema,
    toInput: (form) => ({ ...form, permitNo, operatorId: form.operatorId || null }),
    save: register.mutateAsync,
  })

  if (!permitNo) return <p className="text-ink-muted">The driver gave no permit number.</p>

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      <p className="text-ink-muted">
        No registered jeep has permit <strong>{permitNo}</strong>. If the permit is genuine,
        register the jeep here. If not, reject the request.
      </p>
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField label="Registration number" {...field('regNo')} />
      <TextField label="Seats" type="number" min={1} max={12} {...field('seats')} />
      <SelectField label="Operator" {...field('operatorId')}>
        <OperatorOptions />
      </SelectField>
      <Button type="submit" variant="secondary" loading={saving}>
        Register jeep
      </Button>
    </form>
  )
}

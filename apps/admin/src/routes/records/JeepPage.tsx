import {
  registerJeepRequestSchema,
  updateVehicleRequestSchema,
  type VehicleRecord,
} from '@wildoralk/shared'
import { Banner, Button, SelectField, TextField } from '@wildoralk/ui'
import { useNavigate } from 'react-router'
import { Card } from '../../components/Card.tsx'
import { OperatorOptions } from '../../components/OperatorOptions.tsx'
import { useRegisterJeep } from '../../hooks/useLicences.ts'
import { jeepHooks } from '../../hooks/useRecords.ts'
import { useSchemaForm } from '../../hooks/useSchemaForm.ts'
import { EditRecord, PageFrame } from './EditRecord.tsx'

const back = { to: '/jeeps', label: 'Back to jeeps' }

export function JeepPage() {
  return (
    <EditRecord
      hooks={jeepHooks}
      back={back}
      title={(jeep) => jeep.regNo}
      form={(jeep, save) => (
        <JeepForm
          jeep={jeep}
          // The schema has checked every field; the server checks them all again.
          save={(input) => save(updateVehicleRequestSchema.parse(input))}
        />
      )}
    />
  )
}

export function NewJeepPage() {
  const register = useRegisterJeep()
  const navigate = useNavigate()
  return (
    <PageFrame back={back} title="Register a jeep">
      <Card title="Details">
        <JeepForm
          save={async (input) => {
            const jeep = await register.mutateAsync(registerJeepRequestSchema.parse(input))
            await navigate(`/jeeps/${jeep.vehicleId}`)
          }}
        />
      </Card>
    </PageFrame>
  )
}

interface JeepFormProps {
  jeep?: VehicleRecord
  save: (input: unknown) => Promise<unknown>
}

function JeepForm({ jeep, save }: JeepFormProps) {
  const { form, set, field, onSubmit, banner, saving } = useSchemaForm({
    initial: {
      regNo: jeep?.regNo ?? '',
      permitNo: jeep?.permitNo ?? '',
      seats: String(jeep?.seats ?? 6),
      operatorId: jeep?.operator?.operatorId ?? '',
      retired: jeep?.retired ?? false,
    },
    schema: jeep ? updateVehicleRequestSchema : registerJeepRequestSchema,
    toInput: (values) => ({
      ...values,
      operatorId: values.operatorId || null,
      ...(jeep && { version: jeep.version }),
    }),
    save,
  })

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField label="Registration number" {...field('regNo')} />
      <TextField label="Jeep permit number" {...field('permitNo')} />
      <TextField label="Seats" type="number" min={1} max={12} {...field('seats')} />
      <SelectField label="Operator" {...field('operatorId')}>
        <OperatorOptions current={jeep?.operator} />
      </SelectField>
      {jeep ? (
        <>
          <p className="text-ink-muted">
            {jeep.drivers.length > 0 ? `Used by ${jeep.drivers.join(', ')}.` : 'No driver uses it.'}
          </p>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 accent-forest-900"
              checked={form.retired}
              onChange={(event) => set('retired', event.target.checked)}
            />
            <span>
              <span className="block font-medium">Retired</span>
              <span className="text-sm text-ink-muted">
                Sold or no longer used. It keeps its history but cannot be booked.
              </span>
            </span>
          </label>
        </>
      ) : null}
      <Button type="submit" loading={saving}>
        {jeep ? 'Save jeep' : 'Register jeep'}
      </Button>
    </form>
  )
}

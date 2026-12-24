import {
  createOperatorRequestSchema,
  formatSriLankanMobile,
  OPERATOR_STATUSES,
  updateOperatorRequestSchema,
  type OperatorRecord,
} from '@wildoralk/shared'
import { Banner, Button, SelectField, TextField } from '@wildoralk/ui'
import { useNavigate } from 'react-router'
import { Card } from '../../components/Card.tsx'
import { operatorHooks, useCreateOperator } from '../../hooks/useRecords.ts'
import { useSchemaForm } from '../../hooks/useSchemaForm.ts'
import { EditRecord, PageFrame } from './EditRecord.tsx'
import { OPERATOR_STATUS_LABELS } from './labels.ts'

const back = { to: '/operators', label: 'Back to operators' }

export function OperatorPage() {
  return (
    <EditRecord
      hooks={operatorHooks}
      back={back}
      title={(operator) => operator.name}
      form={(operator, save) => (
        <OperatorForm
          operator={operator}
          save={(input) => save(updateOperatorRequestSchema.parse(input))}
        />
      )}
    />
  )
}

export function NewOperatorPage() {
  const create = useCreateOperator()
  const navigate = useNavigate()
  return (
    <PageFrame back={back} title="Add an operator">
      <Card title="Details">
        <OperatorForm
          save={async (input) => {
            const body = createOperatorRequestSchema.parse(input)
            const { operatorId } = await create.mutateAsync(body)
            await navigate(`/operators/${operatorId}`)
          }}
        />
      </Card>
    </PageFrame>
  )
}

interface OperatorFormProps {
  operator?: OperatorRecord
  save: (input: unknown) => Promise<unknown>
}

function OperatorForm({ operator, save }: OperatorFormProps) {
  const ownerPhone = operator?.owner.phone
  const { field, onSubmit, banner, saving } = useSchemaForm({
    initial: {
      name: operator?.name ?? '',
      permitNo: operator?.permitNo ?? '',
      ownerPhone: ownerPhone ? formatSriLankanMobile(ownerPhone) : '',
      status: operator?.status ?? 'pending',
    },
    schema: operator ? updateOperatorRequestSchema : createOperatorRequestSchema,
    toInput: (form) => ({ ...form, ...(operator && { version: operator.version }) }),
    save,
  })

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField label="Operator name" {...field('name')} />
      <TextField label="Operator permit number" {...field('permitNo')} />
      <TextField
        label="Owner's mobile number"
        hint={
          operator
            ? `Now: ${operator.owner.fullName}. The owner must have a driver account.`
            : 'The owner must already have a driver account.'
        }
        type="tel"
        {...field('ownerPhone')}
      />
      <SelectField
        label="Status"
        hint="Only active operators are shown to visitors. Drivers keep their own licence status."
        {...field('status')}
      >
        {OPERATOR_STATUSES.map((status) => (
          <option key={status} value={status}>
            {OPERATOR_STATUS_LABELS[status]}
          </option>
        ))}
      </SelectField>
      <Button type="submit" loading={saving}>
        {operator ? 'Save operator' : 'Add operator'}
      </Button>
    </form>
  )
}

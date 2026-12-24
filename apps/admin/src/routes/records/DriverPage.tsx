import {
  formatSriLankanMobile,
  updateDriverRequestSchema,
  type DriverRecord,
  type UpdateDriverRequest,
} from '@wildoralk/shared'
import { Banner, Button, TextField } from '@wildoralk/ui'
import { Link } from 'react-router'
import { driverHooks } from '../../hooks/useRecords.ts'
import { useSchemaForm } from '../../hooks/useSchemaForm.ts'
import { EditRecord } from './EditRecord.tsx'

export function DriverPage() {
  return (
    <EditRecord
      hooks={driverHooks}
      back={{ to: '/drivers', label: 'Back to drivers' }}
      title={(driver) => driver.fullName}
      form={(driver, save) => <DriverForm driver={driver} save={save} />}
      footer={(driver) => (
        <Link
          to={`/licences/${driver.driverId}`}
          className="inline-block font-semibold text-forest-700 underline"
        >
          Licence decisions and history
        </Link>
      )}
    />
  )
}

interface DriverFormProps {
  driver: DriverRecord
  save: (body: UpdateDriverRequest) => Promise<unknown>
}

function DriverForm({ driver, save }: DriverFormProps) {
  // Before approval there is no jeep or expiry date to edit: the approval records them.
  const decided = driver.licenceStatus === 'approved' || driver.licenceStatus === 'suspended'
  const { field, onSubmit, banner, saving } = useSchemaForm({
    initial: {
      fullName: driver.fullName,
      phone: driver.phone ? formatSriLankanMobile(driver.phone) : '',
      licenceExpiry: driver.licenceExpiry ?? '',
      jeepRegNo: driver.jeep?.regNo ?? '',
    },
    schema: updateDriverRequestSchema,
    toInput: (form) => ({
      ...form,
      version: driver.version,
      licenceExpiry: form.licenceExpiry || null,
      jeepRegNo: form.jeepRegNo.trim() || null,
    }),
    save,
  })

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField label="Full name" {...field('fullName')} />
      <TextField
        label="Mobile number"
        hint="The driver signs in with this number. Changing it signs them out."
        type="tel"
        {...field('phone')}
      />
      {decided ? (
        <>
          <TextField label="Licence expiry" type="date" {...field('licenceExpiry')} />
          <TextField
            label="Jeep registration number"
            hint="Upcoming bookings move to the new jeep."
            {...field('jeepRegNo')}
          />
        </>
      ) : (
        <p className="text-ink-muted">
          The jeep and licence expiry date are recorded when the licence is approved.
        </p>
      )}
      <Button type="submit" loading={saving}>
        Save driver
      </Button>
    </form>
  )
}

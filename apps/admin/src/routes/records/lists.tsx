import type { DriverRecord, OperatorRecord, VehicleRecord } from '@wildoralk/shared'
import type { Column } from '../../components/DataTable.tsx'
import { NameAndPhone } from '../../components/NameAndPhone.tsx'
import { driverHooks, jeepHooks, operatorHooks } from '../../hooks/useRecords.ts'
import { StatusChip } from '../licences/StatusChip.tsx'
import { jeepLabel, OPERATOR_STATUS_LABELS } from './labels.ts'
import { RecordsListPage } from './RecordsListPage.tsx'

const driverColumns: Column<DriverRecord>[] = [
  { heading: 'Driver', cell: (driver) => <NameAndPhone {...driver} /> },
  { heading: 'Licence', cell: (driver) => <StatusChip status={driver.licenceStatus} /> },
  { heading: 'Expires', cell: (driver) => driver.licenceExpiry ?? 'Not recorded' },
  { heading: 'Jeep', cell: (driver) => jeepLabel(driver.jeep) },
  { heading: 'Operator', cell: (driver) => driver.operatorName ?? 'Independent' },
]

export function DriversPage() {
  return (
    <RecordsListPage
      title="Drivers"
      intro="Contact details, licence expiry and the jeep each driver uses."
      searchHint="Name, phone, licence, jeep or operator"
      useList={driverHooks.useList}
      columns={driverColumns}
      link={(driver) => ({ to: `/drivers/${driver.driverId}`, name: driver.fullName })}
    />
  )
}

const jeepColumns: Column<VehicleRecord>[] = [
  { heading: 'Registration', cell: (jeep) => <span className="font-medium">{jeep.regNo}</span> },
  { heading: 'Permit', cell: (jeep) => jeep.permitNo },
  { heading: 'Seats', cell: (jeep) => jeep.seats },
  { heading: 'Operator', cell: (jeep) => jeep.operator?.name ?? 'Independent' },
  { heading: 'Drivers', cell: (jeep) => jeep.drivers.join(', ') || 'None' },
  { heading: 'Status', cell: (jeep) => (jeep.retired ? 'Retired' : 'In use') },
]

export function JeepsPage() {
  return (
    <RecordsListPage
      title="Jeeps"
      intro="Every registered jeep, with its permit and drivers."
      searchHint="Registration, permit or operator"
      add={{ to: '/jeeps/new', label: 'Register a jeep' }}
      useList={jeepHooks.useList}
      columns={jeepColumns}
      link={(jeep) => ({ to: `/jeeps/${jeep.vehicleId}`, name: jeep.regNo })}
    />
  )
}

const operatorColumns: Column<OperatorRecord>[] = [
  { heading: 'Operator', cell: (operator) => <span className="font-medium">{operator.name}</span> },
  { heading: 'Permit', cell: (operator) => operator.permitNo },
  { heading: 'Status', cell: (operator) => OPERATOR_STATUS_LABELS[operator.status] },
  { heading: 'Owner', cell: (operator) => <NameAndPhone {...operator.owner} /> },
  { heading: 'Jeeps', cell: (operator) => operator.jeepCount },
  { heading: 'Drivers', cell: (operator) => operator.driverCount },
]

export function OperatorsPage() {
  return (
    <RecordsListPage
      title="Operators"
      intro="Only active operators are shown to visitors."
      searchHint="Name, permit or owner"
      add={{ to: '/operators/new', label: 'Add an operator' }}
      useList={operatorHooks.useList}
      columns={operatorColumns}
      link={(operator) => ({ to: `/operators/${operator.operatorId}`, name: operator.name })}
    />
  )
}

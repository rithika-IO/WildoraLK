import type { DriverRecord, OperatorStatus } from '@wildoralk/shared'

export const OPERATOR_STATUS_LABELS: Record<OperatorStatus, string> = {
  pending: 'Pending',
  active: 'Active',
  suspended: 'Suspended',
}

export function jeepLabel(jeep: DriverRecord['jeep']): string {
  if (!jeep) return 'None'
  return jeep.retired ? `${jeep.regNo} (retired)` : jeep.regNo
}

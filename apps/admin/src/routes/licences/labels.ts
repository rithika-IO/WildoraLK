import type { LicenceStatus } from '@wildoralk/shared'

export const STATUS_LABELS: Record<LicenceStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

const ACTION_LABELS: Record<string, string> = {
  'licence.approved': 'Approved',
  'licence.rejected': 'Rejected',
  'licence.suspended': 'Suspended',
  'licence.reinstated': 'Reinstated',
  'driver.updated': 'Driver record edited',
  'licence.resubmitted': 'Details sent again by the driver',
}

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action

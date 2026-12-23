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
  'licence.resubmitted': 'Details sent again by the driver',
}

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action

const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Colombo', // the park's time, wherever the admin's laptop is
})

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

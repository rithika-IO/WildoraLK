import type { LicenceStatus } from '@wildoralk/shared'
import { STATUS_LABELS } from './labels.ts'

const TONES: Record<LicenceStatus, string> = {
  pending: 'bg-accent-300 text-ink',
  approved: 'bg-forest-100 text-forest-800',
  rejected: 'bg-danger-50 text-danger-700',
  suspended: 'bg-danger-700 text-white',
}

/** The word carries the meaning; the colour only supports it. */
export function StatusChip({ status }: { status: LicenceStatus }) {
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${TONES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  )
}

import type { OperatorOption } from '@wildoralk/shared'
import { useOperators } from '../hooks/useLicences.ts'

/** The choices for "Operator". A jeep's own operator is always listed, even when suspended. */
export function OperatorOptions({ current }: { current?: OperatorOption | null | undefined }) {
  const { data = [], error } = useOperators()
  const missing = current && !data.some((option) => option.operatorId === current.operatorId)
  return (
    <>
      <option value="">Independent driver (no operator)</option>
      {missing ? (
        <option value={current.operatorId}>
          {current.name}
          {current.status === 'suspended' ? ' (suspended)' : ''}
        </option>
      ) : null}
      {data.map((option) => (
        <option key={option.operatorId} value={option.operatorId}>
          {option.name}
        </option>
      ))}
      {error ? <option disabled>Operators could not be loaded</option> : null}
    </>
  )
}

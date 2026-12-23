import { useId, type ReactNode } from 'react'

export interface FieldProps {
  label: string
  hint?: string
  error?: string | undefined
}

interface ControlProps {
  id: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
  className: string
}

/**
 * Label, hint and error message around any form control. The error state does not rely on
 * colour alone: a thicker red border, an "Error:" prefix, and aria-invalid / aria-describedby
 * so screen readers read the message together with the control.
 */
export function Field({
  label,
  hint,
  error,
  children,
}: FieldProps & { children: (control: ControlProps) => ReactNode }) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium text-ink">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        className: `block w-full rounded-xl bg-white px-4 py-3 text-ink outline-none focus:ring-2 focus:ring-forest-600 ${
          error ? 'border-2 border-danger-700' : 'border border-ink-muted/50'
        }`,
      })}
      {error ? (
        <p id={errorId} className="text-sm font-semibold text-danger-700">
          Error: {error}
        </p>
      ) : null}
    </div>
  )
}

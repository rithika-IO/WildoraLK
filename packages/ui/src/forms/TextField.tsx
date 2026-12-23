import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Field, type FieldProps } from './Field.tsx'

type Without<T> = Omit<T, 'id' | 'className'>

export function TextField({
  label,
  hint,
  error,
  ...props
}: FieldProps & Without<InputHTMLAttributes<HTMLInputElement>>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <input {...props} {...control} />}
    </Field>
  )
}

export function TextAreaField({
  label,
  hint,
  error,
  ...props
}: FieldProps & Without<TextareaHTMLAttributes<HTMLTextAreaElement>>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <textarea rows={3} {...props} {...control} />}
    </Field>
  )
}

export function SelectField({
  label,
  hint,
  error,
  ...props
}: FieldProps & Without<SelectHTMLAttributes<HTMLSelectElement>>) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <select {...props} {...control} />}
    </Field>
  )
}

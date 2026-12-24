import {
  ApiError,
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  messageFor,
  type FieldErrors,
} from '@wildoralk/shared'
import { useState, type FormEvent } from 'react'

/** The parts of a Zod schema this hook needs. */
interface Schema<Body> {
  safeParse(
    input: unknown,
  ):
    | { success: true; data: Body }
    | { success: false; error: Parameters<typeof fieldErrorsFromZod>[0] }
}

interface Options<Form, Body> {
  initial: Form
  schema: Schema<Body>
  /** Turns the text in the boxes into what the schema expects, e.g. '' into null. */
  toInput: (form: Form) => unknown
  save: (body: Body) => Promise<unknown>
}

/**
 * State for a form that is checked by a shared schema and then sent to the API. Problems the
 * schema finds and problems the API reports end up in the same place: next to the field if
 * there is one, otherwise in the banner.
 */
export function useSchemaForm<Form extends Record<string, string | boolean>, Body>({
  initial,
  schema,
  toInput,
  save,
}: Options<Form, Body>) {
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function set<Name extends keyof Form>(name: Name, value: Form[Name]) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  /** Props for a text field or a select. */
  const field = (name: keyof Form & string) => ({
    value: String(form[name]),
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      set(name, event.target.value as Form[typeof name]),
  })

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setBanner(null)
    setErrors({})
    const parsed = schema.safeParse(toInput(form))
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setSaving(true)
    try {
      await save(parsed.data)
    } catch (error) {
      if (error instanceof ApiError && error.fields.length > 0) setErrors(fieldErrorsFromApi(error))
      else setBanner(messageFor(error))
    } finally {
      setSaving(false)
    }
  }

  return { form, set, field, onSubmit, banner, saving }
}

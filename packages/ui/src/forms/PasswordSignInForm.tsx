import {
  ApiError,
  fieldErrorsFromZod,
  messageFor,
  passwordLoginRequestSchema,
  type AuthSession,
  type FieldErrors,
  type PasswordLoginRequest,
} from '@wildoralk/shared'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Banner } from './Banner.tsx'
import { Button } from './Button.tsx'
import { TextField } from './TextField.tsx'

interface PasswordSignInFormProps {
  /** api.loginVisitor or api.loginAdmin */
  login: (body: PasswordLoginRequest) => Promise<AuthSession>
  onSignedIn: (session: AuthSession) => Promise<void>
  /** Extra content under the button, e.g. a "Create an account" link. */
  footer?: ReactNode
}

/**
 * Email + password sign-in, used by the visitor app (V-02) and the admin console. The API
 * answers a wrong email and a wrong password the same way, and so does this form.
 */
export function PasswordSignInForm({ login, onSignedIn, footer }: PasswordSignInFormProps) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser's own page reload
    setBanner(null)
    const parsed = passwordLoginRequestSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setSubmitting(true)
    try {
      await onSignedIn(await login(parsed.data))
    } catch (error) {
      setBanner(messageFor(error))
      if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
        setForm((current) => ({ ...current, password: '' }))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        value={form.email}
        error={errors.email}
        onChange={(event) => {
          setForm({ ...form, email: event.target.value })
          setErrors({ ...errors, email: undefined })
        }}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={form.password}
        error={errors.password}
        onChange={(event) => {
          setForm({ ...form, password: event.target.value })
          setErrors({ ...errors, password: undefined })
        }}
      />
      <Button type="submit" loading={submitting}>
        Sign in
      </Button>
      {footer}
    </form>
  )
}

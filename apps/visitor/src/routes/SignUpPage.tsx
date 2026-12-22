import {
  ApiError,
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  messageFor,
  PASSWORD_MIN_LENGTH,
  visitorRegisterRequestSchema,
  type FieldErrors,
} from '@wildoralk/shared'
import { Banner, Button, TextField } from '@wildoralk/ui'
import { useAuth } from '@wildoralk/ui/auth'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { api } from '../lib/api.ts'
import { AuthCard } from './AuthCard.tsx'

type Field = 'fullName' | 'email' | 'password'

/**
 * V-01: visitor sign-up. Email + password, because many visitors are tourists without a
 * Sri Lankan SIM, so SMS codes (the driver method) would be costly and unreliable for them.
 */
export function SignUpPage() {
  const { state, signIn } = useAuth()
  const [form, setForm] = useState<Record<Field, string>>({ fullName: '', email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (state.status === 'signedIn') return <Navigate to="/" replace />

  const field = (name: Field) => ({
    value: form[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setForm((current) => ({ ...current, [name]: event.target.value }))
      setErrors((current) => ({ ...current, [name]: undefined }))
    },
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBanner(null)
    const parsed = visitorRegisterRequestSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setSubmitting(true)
    try {
      await signIn(await api.registerVisitor(parsed.data))
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') {
        setErrors({ email: error.message })
      } else if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
        setErrors(fieldErrorsFromApi(error))
      } else {
        setBanner(messageFor(error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard
      title="Create your account"
      intro="Compare operators, send booking requests and follow your safari live."
    >
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        {banner ? <Banner tone="error" message={banner} /> : null}
        <TextField label="Full name" autoComplete="name" {...field('fullName')} />
        <TextField label="Email" type="email" autoComplete="email" {...field('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short sentence is easy to remember and hard to guess.`}
          {...field('password')}
        />
        <Button type="submit" loading={submitting}>
          Create account
        </Button>
        <p className="text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link to="/sign-in" className="font-semibold text-forest-700 underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthCard>
  )
}

import { ApiError, driverRegisterRequestSchema } from '@wildoralk/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { TextField } from '../src/components/TextField.tsx'
import { api } from '../src/lib/api.ts'
import {
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  messageFor,
  type FieldErrors,
} from '../src/lib/errors.ts'
import { colors } from '../src/theme.ts'

type Field = 'fullName' | 'phone' | 'licenceNo' | 'jeepPermitNo'

/** D-01: four fields, no password. The account stays pending until an admin approves it. */
export default function SignUpScreen() {
  const router = useRouter()
  const [form, setForm] = useState<Record<Field, string>>({
    fullName: '',
    phone: '',
    licenceNo: '',
    jeepPermitNo: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Typing in a field clears that field's error, so the driver sees the fix worked.
  const change = (field: Field) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function submit() {
    setBanner(null)
    // Same Zod schema as the API: most mistakes are caught here, without using any signal.
    const parsed = driverRegisterRequestSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setSubmitting(true)
    try {
      const sent = await api.registerDriver(parsed.data)
      router.push({
        pathname: '/verify',
        params: { phone: sent.phone, resendAt: sent.resendAvailableAt, newAccount: '1' },
      })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LICENCE_TAKEN') {
        setErrors({ licenceNo: error.message })
      } else if (error instanceof ApiError && error.code === 'PHONE_TAKEN') {
        setErrors({ phone: error.message })
      } else if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
        setErrors(fieldErrorsFromApi(error))
      } else {
        setBanner(messageFor(error)) // the form keeps what was typed (UC exception flow 3)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const alreadyRegistered = errors.licenceNo !== undefined || errors.phone !== undefined

  return (
    <Screen>
      <Text style={styles.intro}>
        Apply for a driver account. You can use the sightings board once an admin has checked your
        DWC licence and jeep permit.
      </Text>
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField
        label="Full name"
        value={form.fullName}
        onChangeText={change('fullName')}
        error={errors.fullName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <TextField
        label="Mobile number"
        hint="We text you a code to log in. Example: 077 123 4567"
        value={form.phone}
        onChangeText={change('phone')}
        error={errors.phone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
      />
      <TextField
        label="DWC licence number"
        value={form.licenceNo}
        onChangeText={change('licenceNo')}
        error={errors.licenceNo}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <TextField
        label="Jeep permit number"
        value={form.jeepPermitNo}
        onChangeText={change('jeepPermitNo')}
        error={errors.jeepPermitNo}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Button label="Send for verification" onPress={() => void submit()} loading={submitting} />
      <Button
        label={alreadyRegistered ? 'Already registered? Log in' : 'I have an account. Log in'}
        variant="link"
        onPress={() => router.replace('/sign-in')}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  intro: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
})

import { ApiError, licenceResubmitRequestSchema } from '@wildoralk/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { useAuth, useSignedInMe } from '../src/auth/AuthProvider.tsx'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { TextField } from '../src/components/TextField.tsx'
import { api, withAuth } from '../src/lib/api.ts'
import {
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  messageFor,
  type FieldErrors,
} from '../src/lib/errors.ts'
import { colors } from '../src/theme.ts'

/** Correct the licence details while pending, or after a rejection (US01 alternate flow). */
export default function EditLicenceScreen() {
  const router = useRouter()
  const { setMe } = useAuth()
  const me = useSignedInMe()
  const [form, setForm] = useState({
    licenceNo: me?.driver?.licenceNo ?? '',
    jeepPermitNo: me?.driver?.jeepPermitNo ?? '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const change = (field: 'licenceNo' | 'jeepPermitNo') => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function save() {
    setBanner(null)
    const parsed = licenceResubmitRequestSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setSaving(true)
    try {
      setMe(await withAuth(() => api.resubmitLicence(parsed.data)))
      router.back()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LICENCE_TAKEN') {
        setErrors({ licenceNo: error.message })
      } else if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
        setErrors(fieldErrorsFromApi(error))
      } else {
        setBanner(messageFor(error))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen>
      <Text style={styles.text}>
        Saving sends your details back to the admin queue. Your status becomes pending until an
        admin checks them again.
      </Text>
      {banner ? <Banner tone="error" message={banner} /> : null}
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
      <Button label="Send for verification" onPress={() => void save()} loading={saving} />
      <Button label="Cancel" variant="link" onPress={() => router.back()} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
})

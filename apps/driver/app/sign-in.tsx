import { ApiError, driverCodeRequestSchema } from '@wildoralk/shared'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { TextField } from '../src/components/TextField.tsx'
import { api } from '../src/lib/api.ts'
import { fieldErrorsFromZod, messageFor } from '../src/lib/errors.ts'
import { colors } from '../src/theme.ts'

/** D-02: log in with a mobile number; a one-time code is texted to it. */
export default function SignInScreen() {
  const router = useRouter()
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [banner, setBanner] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function sendCode() {
    setBanner(null)
    const parsed = driverCodeRequestSchema.safeParse({ phone })
    if (!parsed.success) {
      setError(fieldErrorsFromZod(parsed.error).phone)
      return
    }
    setSending(true)
    try {
      const sent = await api.requestDriverCode(parsed.data.phone)
      router.push({
        pathname: '/verify',
        params: { phone: sent.phone, resendAt: sent.resendAvailableAt },
      })
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'VALIDATION_FAILED') {
        setError(caught.fields[0]?.message ?? caught.message)
      } else {
        setBanner(messageFor(caught))
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <Screen>
      <Text style={styles.heading}>Fair turns at every sighting</Text>
      <Text style={styles.text}>Log in with the mobile number you signed up with.</Text>
      {banner ? <Banner tone="error" message={banner} /> : null}
      <TextField
        label="Mobile number"
        hint="Example: 077 123 4567"
        value={phone}
        onChangeText={(value) => {
          setPhone(value)
          setError(undefined)
        }}
        error={error}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="send"
        onSubmitEditing={() => void sendCode()}
      />
      <Button label="Send code" onPress={() => void sendCode()} loading={sending} />
      <Button
        label="New driver? Sign up"
        variant="secondary"
        onPress={() => router.push('/sign-up')}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, fontWeight: '700', color: colors.forest900 },
  text: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
})

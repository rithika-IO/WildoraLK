import { ApiError, formatSriLankanMobile } from '@wildoralk/shared'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native'
import { useAuth } from '../src/auth/AuthProvider.tsx'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { api } from '../src/lib/api.ts'
import { messageFor } from '../src/lib/errors.ts'
import { colors } from '../src/theme.ts'

const CODE_LENGTH = 6

/** Whole seconds from now until `iso`, never below zero. */
function secondsUntil(iso: string | undefined): number {
  if (!iso) return 0
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000))
}

/**
 * D-02b: six code boxes. Behind the boxes is ONE hidden text field, so the phone can paste or
 * auto-fill the code from the SMS (iOS "From Messages", Android SMS suggestions) in one go.
 */
export default function VerifyScreen() {
  const params = useLocalSearchParams<{ phone: string; resendAt?: string; newAccount?: string }>()
  const { signIn } = useAuth()
  const input = useRef<TextInputInstance>(null)
  const [code, setCode] = useState('')
  const [resendAt, setResendAt] = useState(params.resendAt)
  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(params.resendAt))
  const [error, setError] = useState<{ message: string; expired: boolean } | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Count down to "Resend code" (D-02b: 0:45), once per second.
  useEffect(() => {
    const timer = setInterval(() => setSecondsLeft(secondsUntil(resendAt)), 1000)
    return () => clearInterval(timer)
  }, [resendAt])

  async function verify(fullCode: string) {
    setBusy(true)
    setError(null)
    try {
      const session = await api.verifyDriverCode(params.phone, fullCode)
      await signIn(session) // the layout then moves the driver to their licence screen
    } catch (caught) {
      setCode('')
      const expired = caught instanceof ApiError && caught.code === 'CODE_EXPIRED'
      setError({ message: messageFor(caught), expired })
      input.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  function change(value: string) {
    const digits = value.replaceAll(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    setError(null)
    if (digits.length === CODE_LENGTH) void verify(digits) // no need to press a button
  }

  async function resend() {
    setInfo(null)
    setError(null)
    try {
      const sent = await api.requestDriverCode(params.phone)
      setResendAt(sent.resendAvailableAt)
      setSecondsLeft(secondsUntil(sent.resendAvailableAt))
      setInfo('A new code is on its way.')
    } catch (caught) {
      setError({ message: messageFor(caught), expired: false })
    }
  }

  const minutes = Math.floor(secondsLeft / 60)
  const seconds = String(secondsLeft % 60).padStart(2, '0')

  return (
    <Screen>
      {params.newAccount ? (
        <Banner
          tone="info"
          message="Your request has been sent for verification. Enter the code to see its status."
        />
      ) : null}
      <Text style={styles.text}>
        We sent a 6-digit code to {formatSriLankanMobile(params.phone)}. It works for 5 minutes.
      </Text>

      <Pressable
        onPress={() => input.current?.focus()}
        accessibilityRole="none"
        accessibilityLabel={`Code, ${code.length} of 6 digits entered`}
        style={styles.boxes}
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <View
            key={index}
            style={[
              styles.box,
              index === code.length && styles.boxActive,
              error ? styles.boxError : null,
            ]}
          >
            <Text style={styles.digit}>{code[index] ?? ''}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={change}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={CODE_LENGTH}
        autoFocus
        editable={!busy}
        style={styles.hiddenInput}
        accessibilityLabel="6-digit code"
      />

      {error ? <Banner tone="error" message={error.message} /> : null}
      {info ? <Banner tone="info" message={info} /> : null}
      {busy ? <Text style={styles.text}>Checking the code...</Text> : null}

      {secondsLeft > 0 ? (
        <Text style={styles.muted}>
          Resend code in {minutes}:{seconds}
        </Text>
      ) : (
        <Button
          label="Resend code"
          variant={error?.expired ? 'primary' : 'secondary'}
          onPress={() => void resend()}
        />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontSize: 15, color: colors.inkMuted, textAlign: 'center' },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1,
    aspectRatio: 0.8,
    maxWidth: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.inkMuted,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderWidth: 2, borderColor: colors.forest900 },
  boxError: { borderWidth: 2, borderColor: colors.danger700 },
  digit: { fontSize: 26, fontWeight: '700', color: colors.ink },
  // Still focusable and fillable, but invisible: the boxes above show what was typed.
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
})

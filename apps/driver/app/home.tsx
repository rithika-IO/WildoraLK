import { StyleSheet, Text } from 'react-native'
import { useAuth, useSignedInMe } from '../src/auth/AuthProvider.tsx'
import { ApiStatus } from '../src/components/ApiStatus.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { useHealth } from '../src/hooks/useHealth.ts'
import { API_URL } from '../src/lib/api.ts'
import { colors } from '../src/theme.ts'

/**
 * Approved drivers land here. It becomes D-05 "Start a trip" when session booking (US03) is
 * built; for now it confirms the approval and keeps the API status check from Phase 0.
 */
export default function HomeScreen() {
  const me = useSignedInMe()
  const { signOut } = useAuth()
  const { data, error } = useHealth()

  return (
    <Screen>
      <Text style={styles.heading}>Welcome, {me?.user.fullName ?? 'driver'}</Text>
      <Text style={styles.text}>
        Your licence is approved. Sessions, the sightings queue and your turn times will appear
        here.
      </Text>
      <ApiStatus apiUrl={API_URL} health={data} error={error} />
      <Button label="Log out" variant="link" onPress={() => void signOut()} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, fontWeight: '700', color: colors.forest900 },
  text: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
})

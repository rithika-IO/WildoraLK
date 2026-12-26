import { colomboDate, formatSriLankanMobile } from '@wildoralk/shared'
import { useAuth, useSignedInMe } from '@wildoralk/ui/auth'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { useSavedPack } from '../src/hooks/useParkPack.ts'
import { savedAtLabel, sizeLabel } from '../src/lib/packText.ts'
import { expiryWarning, initials, longDate } from '../src/lib/profileText.ts'
import { colors } from '../src/theme.ts'

/** D-04: licence status and conduct score at a glance, the driver's details, and log out. */
export default function ProfileScreen() {
  const router = useRouter()
  const { reload, signOut } = useAuth()
  const me = useSignedInMe()
  const { data: pack } = useSavedPack()

  // An admin may have changed the jeep or renewed the licence since the app was opened.
  useFocusEffect(
    useCallback(() => {
      void reload()
    }, [reload]),
  )

  function confirmLogOut() {
    // Logging in needs a text message, which cannot arrive in a dead spot.
    Alert.alert('Log out?', 'You need signal and a new code by text message to log in again.', [
      { text: 'Stay logged in', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])
  }

  const driver = me?.driver
  if (!me || !driver) return null // the layout redirects
  const warning = driver.licenceExpiry ? expiryWarning(driver.licenceExpiry, colomboDate()) : null

  return (
    <Screen>
      <View style={styles.identity}>
        <View style={styles.avatar} importantForAccessibility="no-hide-descendants">
          <Text style={styles.initials}>{initials(me.user.fullName)}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} accessibilityRole="header">
            {me.user.fullName}
          </Text>
          <Text style={styles.muted}>Licence {driver.licenceNo}</Text>
          <Text style={styles.approved}>{'\u2713'} Licence approved</Text>
        </View>
      </View>

      {warning ? (
        <Banner tone="error" message={`${warning} Contact the WildoraLK team to renew it.`} />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.title}>Conduct score: {Math.round(driver.conductScore)} / 100</Text>
        <Text style={styles.muted}>
          Every driver starts at 100. Confirmed rule breaks lower the score.
        </Text>
      </View>

      <View style={styles.card}>
        <Row
          label="Mobile number"
          value={me.user.phone ? formatSriLankanMobile(me.user.phone) : 'Not recorded'}
        />
        <Row
          label="Licence expiry"
          value={driver.licenceExpiry ? longDate(driver.licenceExpiry) : 'Not recorded'}
        />
        <Row label="Jeep" value={driver.jeepRegNo ?? 'Not recorded'} />
        <Row label="Operator" value={driver.operatorName ?? 'Independent driver'} />
        <Text style={styles.muted}>
          Something wrong or changed? Contact the WildoraLK team to update it.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/park-pack')}
        style={({ pressed }) => [styles.card, styles.link, pressed && styles.pressed]}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>Park pack</Text>
          <Text style={styles.muted}>
            {pack
              ? `${sizeLabel(pack.sizeBytes)}, downloaded ${savedAtLabel(pack.downloadedAt)}`
              : 'Not downloaded yet'}
          </Text>
        </View>
        <Text style={styles.chevron}>{'\u203A'}</Text>
      </Pressable>

      <Button label="Log out" variant="secondary" onPress={confirmLogOut} />
    </Screen>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.forest100,
  },
  initials: { fontSize: 20, fontWeight: '700', color: colors.forest800 },
  name: { fontSize: 22, fontWeight: '700', color: colors.forest900 },
  approved: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: colors.forest800 },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 18, gap: 10 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 15, lineHeight: 22, color: colors.inkMuted },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  value: { flexShrink: 1, fontSize: 16, fontWeight: '600', textAlign: 'right', color: colors.ink },
  link: { flexDirection: 'row', alignItems: 'center' },
  pressed: { opacity: 0.85 },
  chevron: { fontSize: 28, color: colors.inkMuted },
})

import { formatSriLankanMobile, type LicenceStatus } from '@wildoralk/shared'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useAuth, useSignedInMe } from '../src/auth/AuthProvider.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { colors } from '../src/theme.ts'

const COPY: Record<Exclude<LicenceStatus, 'approved'>, { title: string; body: string }> = {
  pending: {
    title: 'Your licence is being checked',
    body: 'An admin is checking your DWC licence and jeep permit. This screen updates when they decide.',
  },
  rejected: {
    title: 'Your application needs a fix',
    body: 'An admin could not approve your details. Correct them and send them again.',
  },
  suspended: {
    title: 'Your account is suspended',
    body: 'You cannot use the driver features right now. Contact the WildoraLK team if you think this is a mistake.',
  },
}

/**
 * D-03: signed in but restricted. It explains what happens next and what is locked, so the
 * driver does not think the app is broken. Pull down or tap "Check again" to refresh.
 */
export default function PendingScreen() {
  const router = useRouter()
  const { reload, signOut } = useAuth()
  const me = useSignedInMe()
  const [refreshing, setRefreshing] = useState(false)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    await reload()
    setRefreshing(false)
  }, [reload])

  // Check again whenever the driver comes back to this screen.
  useFocusEffect(
    useCallback(() => {
      void reload()
    }, [reload]),
  )

  const driver = me?.driver
  if (!me || !driver || driver.licenceStatus === 'approved') return null // layout redirects
  const copy = COPY[driver.licenceStatus]

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={styles.card} accessibilityLiveRegion="polite">
        <Text style={styles.status}>{driver.licenceStatus.toUpperCase()}</Text>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.text}>{copy.body}</Text>
        {driver.statusReason ? (
          <View style={styles.reason}>
            <Text style={styles.reasonLabel}>Reason from the admin</Text>
            <Text style={styles.text}>{driver.statusReason}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.subtitle}>Locked until your licence is approved</Text>
        <Text style={styles.text}>{'\u2022'} Booking safari sessions</Text>
        <Text style={styles.text}>{'\u2022'} The sightings board and turn times</Text>
        <Text style={styles.text}>{'\u2022'} Trip QR codes for visitors</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.subtitle}>Your details</Text>
        <Detail label="Name" value={me.user.fullName} />
        <Detail label="Mobile" value={me.user.phone ? formatSriLankanMobile(me.user.phone) : '-'} />
        <Detail label="DWC licence" value={driver.licenceNo} />
        <Detail label="Jeep permit" value={driver.jeepPermitNo ?? '-'} />
      </View>

      {driver.licenceStatus === 'rejected' ? (
        <Button label="Fix and send again" onPress={() => router.push('/edit-licence')} />
      ) : (
        <Button label="Check again" onPress={() => void refresh()} loading={refreshing} />
      )}
      {driver.licenceStatus === 'pending' ? (
        <Button
          label="Edit details"
          variant="secondary"
          onPress={() => router.push('/edit-licence')}
        />
      ) : null}
      <Button label="Log out" variant="link" onPress={() => void signOut()} />
    </Screen>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 18, gap: 10 },
  status: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: colors.accent700 },
  title: { fontSize: 22, fontWeight: '700', color: colors.forest900 },
  subtitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  text: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
  reason: { backgroundColor: colors.danger50, borderRadius: 12, padding: 12, gap: 4 },
  reasonLabel: { fontSize: 14, fontWeight: '700', color: colors.danger700 },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 15, color: colors.inkMuted },
  detailValue: { fontSize: 15, fontWeight: '600', color: colors.ink, flexShrink: 1 },
})

import type { HealthReport } from '@wildoralk/shared'
import { StyleSheet, Text, View } from 'react-native'
import { colors } from '../theme.ts'

interface Badge {
  label: string
  background: string
  text: string
}

interface ApiStatusProps {
  apiUrl: string
  health: HealthReport | undefined
  error: Error | null
}

/** Native version of the web apps' ApiStatusCard: can this phone reach the API? */
export function ApiStatus({ apiUrl, health, error }: ApiStatusProps) {
  let badge: Badge = { label: 'Checking...', background: colors.sand100, text: colors.inkMuted }
  let detail = `Contacting ${apiUrl}`

  if (error) {
    badge = { label: 'API unreachable', background: colors.danger50, text: colors.danger700 }
    detail = `${error.message}. Is the API running, and is EXPO_PUBLIC_API_URL your computer's IP?`
  } else if (health?.status === 'ok') {
    badge = { label: 'Connected', background: colors.forest100, text: colors.forest800 }
    detail = `API and database are up (PostGIS ${health.postgis ?? 'unknown'}).`
  } else if (health) {
    badge = { label: 'Database down', background: colors.accent300, text: colors.accent700 }
    detail = 'The API is running but cannot reach PostgreSQL.'
  }

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Text style={styles.title}>API status</Text>
      <Text style={[styles.badge, { backgroundColor: badge.background, color: badge.text }]}>
        {badge.label}
      </Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '600', color: colors.ink },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 14,
    fontWeight: '500',
  },
  detail: { fontSize: 14, color: colors.inkMuted },
})

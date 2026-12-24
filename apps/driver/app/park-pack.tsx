import { isOffline, PARK_NAME, type ParkPack } from '@wildoralk/shared'
import { useAuth } from '@wildoralk/ui/auth'
import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { Screen } from '../src/components/Screen.tsx'
import {
  useDownloadPack,
  usePackFreshness,
  useSavedPack,
  type PackFreshness,
} from '../src/hooks/useParkPack.ts'
import { messageFor } from '../src/lib/errors.ts'
import { savedAtLabel, sizeLabel } from '../src/lib/packText.ts'
import { colors } from '../src/theme.ts'

const FRESHNESS: Record<PackFreshness, string> = {
  checking: 'Checking for updates...',
  unknown: 'No signal to check for updates. You can keep using this pack.',
  current: 'Up to date',
  outdated: 'The park rules have changed. Update before you enter.',
}

/** D-15 (US08): download the park pack, and read it with or without signal. */
export default function ParkPackScreen() {
  const { state, reload } = useAuth()
  // After opening the app in a dead spot we do not know who is signed in, so only reading works.
  const online = state.status === 'signedIn'
  const { data: saved, error, isPending } = useSavedPack()
  const freshness = usePackFreshness(online)
  const download = useDownloadPack()

  if (isPending) return <ActivityIndicator style={styles.loading} color={colors.forest900} />

  const problem = isOffline(download.error)
    ? 'The download needs signal. Try again when you have a connection.'
    : messageFor(download.error)
  let downloadLabel = 'Download park pack'
  if (saved) downloadLabel = freshness === 'outdated' ? 'Update park pack' : 'Download again'

  return (
    <Screen>
      <Text style={styles.intro}>
        Save the park information before you enter. The pack works without mobile data.
      </Text>

      {download.error ? (
        <Banner
          tone="error"
          message={`${problem}${saved ? ' Your saved pack was not changed.' : ''}`}
        />
      ) : null}
      {error ? <Banner tone="error" message="The saved pack could not be read." /> : null}
      {download.isSuccess ? <Banner tone="info" message="Saved on this phone." /> : null}

      <Card title={`${PARK_NAME} park pack`}>
        {saved ? (
          <>
            <Text style={styles.text}>
              {sizeLabel(saved.sizeBytes)}, downloaded {savedAtLabel(saved.downloadedAt)}
            </Text>
            <Text style={styles.text}>Version {saved.pack.version}</Text>
            <Text style={[styles.text, freshness === 'outdated' && styles.outdated]}>
              {FRESHNESS[freshness]}
            </Text>
          </>
        ) : (
          <Text style={styles.text}>
            Not downloaded yet. It holds the roads, speed limits and viewing rules.
          </Text>
        )}
      </Card>

      {online ? (
        <Button
          label={downloadLabel}
          variant={saved && freshness !== 'outdated' ? 'secondary' : 'primary'}
          loading={download.isPending}
          onPress={() => download.mutate()}
        />
      ) : (
        <Button label="Try to connect" variant="secondary" onPress={() => void reload()} />
      )}

      {saved ? <PackContents pack={saved.pack} /> : null}
    </Screen>
  )
}

/** Everything here comes from the phone, never from the server. */
function PackContents({ pack }: { pack: ParkPack }) {
  const roadsIn = (zoneId: string) =>
    pack.roads.features
      .filter((road) => road.properties.zoneId === zoneId)
      .map((road) => road.properties.name)

  return (
    <>
      <Card title="Speed limits">
        {pack.zones.map((zone) => (
          <Row
            key={zone.zoneId}
            label={zone.name}
            detail={roadsIn(zone.zoneId).join(', ')}
            value={`${zone.speedLimit} km/h`}
          />
        ))}
      </Card>
      <Card title="Viewing rules">
        {pack.species.map((rule) => (
          <Row
            key={rule.species}
            label={rule.species}
            detail={`Up to ${rule.defaultCap} jeeps at a time`}
            value={`${rule.viewMinutes} min each`}
          />
        ))}
      </Card>
      <Card title="Signal map">
        <Text style={styles.text}>
          {pack.signal.features.length > 0
            ? `${pack.signal.features.length} areas mapped`
            : 'Not available yet.'}
        </Text>
      </Card>
    </>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )
}

function Row({ label, detail, value }: { label: string; detail: string; value: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.text}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text style={styles.value}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  intro: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 18, gap: 10 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  outdated: { fontWeight: '700', color: colors.accent700 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowText: { flex: 1 },
  detail: { fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  value: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: colors.forest800 },
})

import { PARK_NAME } from '@wildoralk/shared'
import { useRouter } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { usePackFreshness, useSavedPack } from '../hooks/useParkPack.ts'
import { savedAtLabel } from '../lib/packText.ts'
import { colors } from '../theme.ts'
import { Button } from './Button.tsx'

/** On the home screen: is this phone ready for the dead spots? Asks for an update if not. */
export function ParkPackCard() {
  const router = useRouter()
  const { data: saved, isPending } = useSavedPack()
  const freshness = usePackFreshness(true)
  if (isPending) return null

  const outdated = saved && freshness === 'outdated'
  let text = `Download ${PARK_NAME} before you enter, so the app works where there is no signal.`
  if (saved) text = `Saved ${savedAtLabel(saved.downloadedAt)}. Works without signal.`
  if (outdated) text = 'The park rules have changed. Update your park pack while you have signal.'

  return (
    <View style={[styles.card, (!saved || outdated) && styles.attention]}>
      <Text style={styles.title}>{outdated ? 'Park pack update' : 'Park pack'}</Text>
      <Text style={styles.text}>{text}</Text>
      <Button
        label={saved && !outdated ? 'View park pack' : 'Go to park pack'}
        variant="secondary"
        onPress={() => router.push('/park-pack')}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.white,
    padding: 18,
    gap: 10,
  },
  attention: { borderColor: colors.accent700 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
})

import { Redirect, useRouter } from 'expo-router'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '@wildoralk/ui/auth'
import { Button } from '../src/components/Button.tsx'
import { useSavedPack } from '../src/hooks/useParkPack.ts'
import { colors } from '../src/theme.ts'

/** "/" decides where the driver should be. It shows nothing itself except while loading. */
export default function Index() {
  const { state, reload, signOut } = useAuth()

  if (state.status === 'loading') {
    return (
      <View style={styles.centre}>
        <ActivityIndicator size="large" color={colors.forest900} />
      </View>
    )
  }
  if (state.status === 'offline') return <NoSignal onRetry={() => void reload()} />
  if (state.status === 'signedOut') return <Redirect href="/sign-in" />
  if (state.status === 'wrongRole') {
    return (
      <View style={styles.centre}>
        <Text style={styles.heading}>This app is for drivers</Text>
        <Text style={styles.text}>
          You are signed in with a {state.me.user.role} account. Log out, then log in with the
          mobile number of your driver account.
        </Text>
        <Button label="Log out" onPress={() => void signOut()} />
      </View>
    )
  }
  return <Redirect href={state.me.driver?.licenceStatus === 'approved' ? '/home' : '/pending'} />
}

/** The app was opened in a dead spot. The saved park pack still works. */
function NoSignal({ onRetry }: { onRetry: () => void }) {
  const router = useRouter()
  const { data: saved } = useSavedPack()
  return (
    <View style={styles.centre}>
      <Text style={styles.heading}>No signal</Text>
      <Text style={styles.text}>
        WildoraLK could not reach the server to check your account. Move to an area with signal and
        try again.
      </Text>
      <Button label="Try again" onPress={onRetry} />
      {saved ? (
        <Button
          label="Open saved park pack"
          variant="secondary"
          onPress={() => router.push('/park-pack')}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  centre: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: colors.cream,
  },
  heading: { fontSize: 24, fontWeight: '700', color: colors.forest900 },
  text: { fontSize: 16, lineHeight: 23, color: colors.inkMuted },
})

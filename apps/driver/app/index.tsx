import { Redirect } from 'expo-router'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { useAuth } from '../src/auth/AuthProvider.tsx'
import { Button } from '../src/components/Button.tsx'
import { colors } from '../src/theme.ts'

/** "/" decides where the driver should be. It shows nothing itself except while loading. */
export default function Index() {
  const { state, reload } = useAuth()

  if (state.status === 'loading') {
    return (
      <View style={styles.centre}>
        <ActivityIndicator size="large" color={colors.forest900} />
      </View>
    )
  }
  if (state.status === 'offline') {
    return (
      <View style={styles.centre}>
        <Text style={styles.heading}>No signal</Text>
        <Text style={styles.text}>
          WildoraLK could not reach the server to check your account. Move to an area with signal
          and try again.
        </Text>
        <Button label="Try again" onPress={() => void reload()} />
      </View>
    )
  }
  if (state.status === 'signedOut') return <Redirect href="/sign-in" />
  return <Redirect href={state.me.driver?.licenceStatus === 'approved' ? '/home' : '/pending'} />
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

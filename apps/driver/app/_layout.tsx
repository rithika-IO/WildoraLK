import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { AppState, StyleSheet } from 'react-native'
import { AuthProvider, useAuth } from '@wildoralk/ui/auth'
import { session } from '../src/lib/api.ts'
import { colors } from '../src/theme.ts'

const DRIVER_ONLY = ['driver'] as const

/**
 * Root of the app. Expo Router turns every file in app/ into a screen (app/index.tsx is "/").
 * This layout wraps all screens: one QueryClient for API caching, the signed-in state, and a
 * stack navigator.
 */
export default function RootLayout() {
  // useState keeps the same QueryClient across re-renders.
  const [queryClient] = useState(() => new QueryClient())

  // Phones keep apps open in the background for days. This tells TanStack Query when the driver
  // comes back, so places left and the park pack version are checked again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) =>
      focusManager.setFocused(status === 'active'),
    )
    return () => subscription.remove()
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        session={session}
        allowedRoles={DRIVER_ONLY}
        onSignedOut={() => queryClient.clear()} // forget cached data of the previous driver
      >
        <StatusBar style="light" />
        <Screens />
      </AuthProvider>
    </QueryClientProvider>
  )
}

/**
 * Stack.Protected hides screens whose guard is false. If a signed-out driver somehow lands on
 * the pending screen (or a signed-in one on sign-in), they go straight to the screen that fits
 * their state. Straight there, not through "/": two redirects in a row can lose the second one,
 * which left a blank screen after signing in. The API still checks every request: this is for a
 * smooth app, not for security.
 */
function Screens() {
  const { state } = useAuth()
  const signedIn = state.status === 'signedIn'
  const approved = signedIn && state.me.driver?.licenceStatus === 'approved'

  let landing = 'index' // loading, offline or wrong role: app/index.tsx explains
  if (state.status === 'signedOut') landing = 'sign-in'
  if (signedIn) landing = approved ? 'home' : 'pending'

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.forest900 },
        headerTintColor: colors.cream,
        contentStyle: { backgroundColor: colors.cream },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />

      <Stack.Protected guard={state.status === 'signedOut'} redirectTo={landing}>
        <Stack.Screen name="sign-in" options={{ title: 'Log in', headerBackVisible: false }} />
        <Stack.Screen name="sign-up" options={{ title: 'Driver sign up' }} />
        <Stack.Screen name="verify" options={{ title: 'Enter code' }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !approved} redirectTo={landing}>
        <Stack.Screen
          name="pending"
          options={{ title: 'Your licence', headerBackVisible: false }}
        />
        <Stack.Screen name="edit-licence" options={{ title: 'Edit licence details' }} />
      </Stack.Protected>

      <Stack.Protected guard={approved} redirectTo={landing}>
        <Stack.Screen
          name="home"
          options={{
            title: 'WildoraLK Driver',
            headerBackVisible: false,
            headerRight: ProfileLink,
          }}
        />
        <Stack.Screen name="profile" options={{ title: 'Profile' }} />
      </Stack.Protected>

      {/* Also when the app was opened in a dead spot: the saved pack is there for exactly that. */}
      <Stack.Protected guard={approved || state.status === 'offline'} redirectTo={landing}>
        <Stack.Screen name="park-pack" options={{ title: 'Park pack' }} />
      </Stack.Protected>
    </Stack>
  )
}

/** In the header of the home screen. M2's bottom tabs (Map, Bookings, Conduct) can replace it. */
function ProfileLink() {
  return (
    <Link href="/profile" accessibilityRole="button" style={styles.profileLink}>
      Profile
    </Link>
  )
}

const styles = StyleSheet.create({
  // Padding makes the area to tap at least 44 px high.
  profileLink: { padding: 12, fontSize: 17, fontWeight: '700', color: colors.cream },
})

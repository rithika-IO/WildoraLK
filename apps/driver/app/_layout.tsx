import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { colors } from '../src/theme.ts'

/**
 * Root of the app. Expo Router turns every file in app/ into a screen (app/index.tsx is "/").
 * This layout wraps all screens: one QueryClient for API caching, and a stack navigator.
 */
export default function RootLayout() {
  // useState keeps the same QueryClient across re-renders.
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.forest900 },
          headerTintColor: colors.cream,
          contentStyle: { backgroundColor: colors.cream },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'WildoraLK Driver' }} />
      </Stack>
    </QueryClientProvider>
  )
}

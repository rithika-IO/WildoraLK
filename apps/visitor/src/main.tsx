import '@fontsource-variable/inter'
import '@fontsource-variable/outfit'
import './index.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@wildoralk/ui/auth'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { session } from './lib/api.ts'
import { router } from './router.tsx'

// One QueryClient for the whole app: it holds the cache of every API response.
const queryClient = new QueryClient()
const VISITORS_ONLY = ['visitor'] as const

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element in index.html')

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        session={session}
        allowedRoles={VISITORS_ONLY}
        onSignedOut={() => queryClient.clear()}
      >
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)

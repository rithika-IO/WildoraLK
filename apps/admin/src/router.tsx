import { createBrowserRouter } from 'react-router'
import { HomePage } from './routes/HomePage.tsx'
import { NotFoundPage } from './routes/NotFoundPage.tsx'
import { RequireAdmin } from './routes/RequireAdmin.tsx'
import { RootLayout } from './routes/RootLayout.tsx'
import { SignInPage } from './routes/SignInPage.tsx'

/**
 * Every page except sign-in is inside <RequireAdmin>, so new admin pages (licence queue in
 * US02, rules, appeals) are protected just by being added there.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { path: 'sign-in', element: <SignInPage /> },
      {
        element: <RequireAdmin />,
        children: [
          { index: true, element: <HomePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

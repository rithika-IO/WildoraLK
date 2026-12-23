import { createBrowserRouter } from 'react-router'
import { HomePage } from './routes/HomePage.tsx'
import { LicenceDetailPage } from './routes/licences/LicenceDetailPage.tsx'
import { LicenceQueuePage } from './routes/licences/LicenceQueuePage.tsx'
import { NotFoundPage } from './routes/NotFoundPage.tsx'
import { RequireAdmin } from './routes/RequireAdmin.tsx'
import { RootLayout } from './routes/RootLayout.tsx'
import { RulesPage } from './routes/rules/RulesPage.tsx'
import { SignInPage } from './routes/SignInPage.tsx'

/**
 * Every page except sign-in is inside <RequireAdmin>, so new admin pages (appeals, for example)
 * are protected just by being added there.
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
          { path: 'licences', element: <LicenceQueuePage /> },
          { path: 'licences/:driverId', element: <LicenceDetailPage /> },
          { path: 'rules', element: <RulesPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

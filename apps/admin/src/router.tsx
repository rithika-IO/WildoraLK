import { createBrowserRouter } from 'react-router'
import { HomePage } from './routes/HomePage.tsx'
import { LicenceDetailPage } from './routes/licences/LicenceDetailPage.tsx'
import { LicenceQueuePage } from './routes/licences/LicenceQueuePage.tsx'
import { NotFoundPage } from './routes/NotFoundPage.tsx'
import { RequireAdmin } from './routes/RequireAdmin.tsx'
import { RootLayout } from './routes/RootLayout.tsx'
import { DriverPage } from './routes/records/DriverPage.tsx'
import { JeepPage, NewJeepPage } from './routes/records/JeepPage.tsx'
import { DriversPage, JeepsPage, OperatorsPage } from './routes/records/lists.tsx'
import { NewOperatorPage, OperatorPage } from './routes/records/OperatorPage.tsx'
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
          { path: 'drivers', element: <DriversPage /> },
          { path: 'drivers/:id', element: <DriverPage /> },
          { path: 'jeeps', element: <JeepsPage /> },
          { path: 'jeeps/new', element: <NewJeepPage /> },
          { path: 'jeeps/:id', element: <JeepPage /> },
          { path: 'operators', element: <OperatorsPage /> },
          { path: 'operators/new', element: <NewOperatorPage /> },
          { path: 'operators/:id', element: <OperatorPage /> },
          { path: 'rules', element: <RulesPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

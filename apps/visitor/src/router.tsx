import { createBrowserRouter } from 'react-router'
import { HomePage } from './routes/HomePage.tsx'
import { NotFoundPage } from './routes/NotFoundPage.tsx'
import { RootLayout } from './routes/RootLayout.tsx'

/** Every page of the app. New feature pages are added as children of the root layout. */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

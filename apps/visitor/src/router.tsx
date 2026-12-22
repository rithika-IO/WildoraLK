import { createBrowserRouter } from 'react-router'
import { HomePage } from './routes/HomePage.tsx'
import { NotFoundPage } from './routes/NotFoundPage.tsx'
import { RootLayout } from './routes/RootLayout.tsx'
import { SignInPage } from './routes/SignInPage.tsx'
import { SignUpPage } from './routes/SignUpPage.tsx'

/** Every page of the app. New feature pages are added as children of the root layout. */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'sign-in', element: <SignInPage /> },
      { path: 'sign-up', element: <SignUpPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

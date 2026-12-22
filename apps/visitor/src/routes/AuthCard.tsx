import type { ReactNode } from 'react'

/** The centred white card that the sign-in and sign-up pages sit in. */
export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string
  intro: string
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-card sm:p-8">
      <h1 className="font-display text-2xl font-semibold text-forest-900">{title}</h1>
      <p className="mt-2 mb-6 text-ink-muted">{intro}</p>
      {children}
    </div>
  )
}

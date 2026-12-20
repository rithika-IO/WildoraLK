import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="space-y-3">
      <h1 className="font-display text-2xl font-semibold text-forest-900">Page not found</h1>
      <Link to="/" className="text-forest-700 underline">
        Back to the start
      </Link>
    </div>
  )
}

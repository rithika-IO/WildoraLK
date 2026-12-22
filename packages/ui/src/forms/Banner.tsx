/** A message above a form: problems in red (announced at once), information in green. */
export function Banner({ tone, message }: { tone: 'error' | 'info'; message: string }) {
  const error = tone === 'error'
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`rounded-xl border p-4 text-sm ${
        error
          ? 'border-danger-700 bg-danger-50 text-danger-700'
          : 'border-forest-700 bg-forest-100 text-forest-800'
      }`}
    >
      {error ? 'Error: ' : ''}
      {message}
    </div>
  )
}

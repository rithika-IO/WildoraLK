import { Button } from '@wildoralk/ui'

interface PaginationProps {
  page: number
  limit: number
  total: number
  onPage: (page: number) => void
}

export function Pagination({ page, limit, total, onPage }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / limit))
  if (pages === 1 && page === 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4">
      <Button
        variant="secondary"
        className="sm:w-auto"
        disabled={page <= 1}
        onClick={() => onPage(Math.min(page - 1, pages))}
      >
        Previous
      </Button>
      <span className="shrink-0 text-sm text-ink-muted">
        Page {page} of {pages}
      </span>
      <Button
        variant="secondary"
        className="sm:w-auto"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </nav>
  )
}

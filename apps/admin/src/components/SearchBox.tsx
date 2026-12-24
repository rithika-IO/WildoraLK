import { Button } from '@wildoralk/ui'
import type { FormEvent } from 'react'

interface SearchBoxProps {
  value: string
  /** What can be searched, e.g. "Name, phone, licence or permit". */
  hint: string
  onSearch: (text: string) => void
}

export function SearchBox({ value, hint, onSearch }: SearchBoxProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = new FormData(event.currentTarget).get('search')
    onSearch(typeof text === 'string' ? text.trim() : '')
  }

  return (
    <form onSubmit={submit} role="search" className="flex gap-2">
      <input
        key={value} // a new key resets the box when the URL changes (Back button)
        name="search"
        type="search"
        defaultValue={value}
        aria-label={`Search by ${hint.charAt(0).toLowerCase()}${hint.slice(1)}`}
        placeholder={hint}
        maxLength={100}
        className="w-full rounded-xl border border-ink-muted/50 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-forest-600"
      />
      <div className="w-28 shrink-0">
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </div>
    </form>
  )
}

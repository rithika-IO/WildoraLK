import type { ReactNode } from 'react'
import { Link } from 'react-router'

export interface Column<Item> {
  heading: string
  cell: (item: Item) => ReactNode
}

interface DataTableProps<Item> {
  items: Item[]
  columns: Column<Item>[]
  /** The link at the end of each row. `name` tells screen readers which row it belongs to. */
  action: (item: Item) => { to: string; label: string; name: string }
  /** Old rows stay visible, dimmed, while the next page loads. */
  stale: boolean
}

export function DataTable<Item>({ items, columns, action, stale }: DataTableProps<Item>) {
  return (
    <div
      className={`relative overflow-x-auto rounded-2xl bg-white shadow-card ${stale ? 'opacity-60' : ''}`}
    >
      <table className="w-full text-left whitespace-nowrap">
        <thead className="border-b border-sand-200 text-sm text-ink-muted">
          <tr>
            {columns.map(({ heading }) => (
              <th key={heading} scope="col" className="px-4 py-3 font-medium">
                {heading}
              </th>
            ))}
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sand-100">
          {items.map((item) => {
            const { to, label, name } = action(item)
            return (
              <tr key={to}>
                {columns.map(({ heading, cell }) => (
                  <td key={heading} className="px-4 py-3">
                    {cell(item)}
                  </td>
                ))}
                <td className="px-4 py-3 text-right">
                  <Link
                    to={to}
                    aria-label={`${label} ${name}`}
                    className="font-semibold text-forest-700 underline"
                  >
                    {label}
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

import { dayLabel } from './sessionText.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const WARN_DAYS = 30

/** "Nimal Perera (demo)" -> "NP". Works for Sinhala and Tamil names too. */
export function initials(fullName: string): string {
  const words = fullName.split(/\s+/).filter((word) => /^\p{L}/u.test(word))
  const first = words.at(0) ?? ''
  const last = words.length > 1 ? (words.at(-1) ?? '') : ''
  // Array.from splits into whole characters, where [0] could cut one in half.
  return [first, last]
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase()
}

/** "2027-06-30" -> "30 Jun 2027" */
export const longDate = (date: string) => `${dayLabel(date).day} ${date.slice(0, 4)}`

/**
 * A licence is valid up to and including its expiry date. After it, sessions cannot be booked,
 * so the driver is warned a month ahead. null = nothing to warn about. Both are YYYY-MM-DD.
 */
export function expiryWarning(expiry: string, today: string): string | null {
  const days = Math.round((Date.parse(expiry) - Date.parse(today)) / DAY_MS)
  if (days > WARN_DAYS) return null
  if (days < 0) return 'Your licence has expired, so you cannot book sessions.'
  if (days === 0) return 'Your licence expires today.'
  return `Your licence expires in ${days} ${days === 1 ? 'day' : 'days'}.`
}

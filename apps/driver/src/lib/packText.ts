import { dayLabel } from './sessionText.ts'

const SRI_LANKA_MS = 5.5 * 60 * 60 * 1000 // always UTC+05:30, no daylight saving

/** "2026-12-25T00:40:00Z" -> "Fri 25 Dec, 06:10" in Sri Lankan time. */
export function savedAtLabel(iso: string): string {
  const local = new Date(new Date(iso).getTime() + SRI_LANKA_MS).toISOString()
  const { weekday, day } = dayLabel(local.slice(0, 10))
  return `${weekday} ${day}, ${local.slice(11, 16)}`
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`
  const kb = bytes / 1024
  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`
}

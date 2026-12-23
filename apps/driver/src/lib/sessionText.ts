import { SESSION_START_TIMES, type ParkSession, type SessionSlot } from '@wildoralk/shared'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

/** "2026-12-25" -> { weekday: 'Fri', day: '25 Dec' }. UTC in and out, so the day never shifts. */
export function dayLabel(date: string) {
  const day = new Date(`${date}T00:00:00Z`)
  return {
    weekday: WEEKDAYS[day.getUTCDay()] ?? '',
    day: `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()] ?? ''}`,
  }
}

export const slotLabel = (slot: SessionSlot) =>
  `${slot === 'morning' ? 'Morning' : 'Afternoon'}, from ${SESSION_START_TIMES[slot]}`

/** Why a session cannot be booked, or null when it can. The API decides again on every tap. */
export function whyNotBookable(session: ParkSession, now: Date): string | null {
  if (session.status === 'closed') return 'Closed by the park'
  if (session.status === 'cancelled') return 'Cancelled by the park'
  if (new Date(session.startsAt) <= now) return 'Already started'
  if (session.placesLeft === 0) return 'Full'
  return null
}

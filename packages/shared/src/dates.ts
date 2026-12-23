/**
 * Today's date in Sri Lanka as "YYYY-MM-DD". The server may run in another time zone (UTC on
 * Railway), where between midnight and 05:30 Colombo time it is still "yesterday". Park sessions
 * and licence expiry dates follow the Sri Lankan calendar, so always use this instead of
 * new Date().toISOString().slice(0, 10).
 */
export function colomboDate(at: Date = new Date(), daysLater = 0): string {
  const day = new Date(at.getTime() + daysLater * 24 * 60 * 60 * 1000)
  // The en-CA locale writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(day)
}

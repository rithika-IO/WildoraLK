/**
 * Sri Lankan mobile numbers, as drivers type them, turned into one stored format (E.164).
 *
 * Drivers write the same number many ways: "077 123 4567", "0771234567", "+94 77 123 4567",
 * "94771234567". If we stored them as typed, one person could sign up twice and sign-in
 * lookups would miss. So the app and the API both normalise to "+94771234567" before use.
 *
 * Sri Lankan mobiles are 07X followed by 7 digits (07X XXX XXXX), i.e. +947 then 8 digits.
 */
const E164_SRI_LANKA_MOBILE = /^\+947\d{8}$/

export function normaliseSriLankanMobile(input: string): string | null {
  // Keep a leading "+" and the digits; drop spaces, dashes, brackets and dots.
  const trimmed = input.trim()
  const digits = trimmed.replaceAll(/\D/g, '')
  let national: string
  if (trimmed.startsWith('+')) {
    if (!digits.startsWith('94')) return null
    national = digits.slice(2)
  } else if (digits.startsWith('94') && digits.length === 11) {
    national = digits.slice(2)
  } else if (digits.startsWith('0')) {
    national = digits.slice(1)
  } else {
    national = digits
  }
  const e164 = `+94${national}`
  return E164_SRI_LANKA_MOBILE.test(e164) ? e164 : null
}

/** "+94771234567" -> "077 123 4567", for showing a number back to the driver. */
export function formatSriLankanMobile(e164: string): string {
  if (!E164_SRI_LANKA_MOBILE.test(e164)) return e164
  const national = `0${e164.slice(3)}`
  return `${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`
}

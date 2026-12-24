import { formatSriLankanMobile } from '@wildoralk/shared'

/** A person in a table cell: the name, with the phone number below it. */
export function NameAndPhone({ fullName, phone }: { fullName: string; phone: string | null }) {
  return (
    <>
      <span className="block font-medium">{fullName}</span>
      <span className="text-sm text-ink-muted">
        {phone ? formatSriLankanMobile(phone) : 'No phone'}
      </span>
    </>
  )
}

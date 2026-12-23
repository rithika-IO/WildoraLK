import {
  ApiError,
  fieldErrorsFromApi,
  fieldErrorsFromZod,
  licenceDecisionSchema,
  messageFor,
  type FieldErrors,
  type LicenceDetail,
} from '@wildoralk/shared'
import { useState } from 'react'
import { useDecideLicence } from '../../hooks/useLicences.ts'

/** Shared by the approve, reject, suspend and reinstate forms: validate, send, show errors. */
export function useDecisionForm(licence: LicenceDetail) {
  const mutation = useDecideLicence(licence.driverId)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [banner, setBanner] = useState<string | null>(null)

  function submit(decision: Record<string, unknown>) {
    setBanner(null)
    setErrors({})
    const { licenceNo, jeepPermitNo } = licence
    const parsed = licenceDecisionSchema.safeParse({
      ...decision,
      reviewed: { licenceNo, jeepPermitNo }, // exactly what is on this admin's screen
    })
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    mutation.mutate(parsed.data, {
      onError: (error) => {
        if (error instanceof ApiError && error.fields.length > 0) {
          setErrors(fieldErrorsFromApi(error))
        } else {
          setBanner(messageFor(error))
        }
      },
    })
  }

  return { submit, errors, banner, saving: mutation.isPending }
}

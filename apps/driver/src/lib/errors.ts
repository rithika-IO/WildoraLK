import { messageFor as sharedMessageFor } from '@wildoralk/shared'

export { fieldErrorsFromApi, fieldErrorsFromZod, type FieldErrors } from '@wildoralk/shared'

// In Yala, "no connection" usually means a dead spot, so the driver app says it that way.
const NO_SIGNAL =
  'No signal right now. Your details are kept here; try again when you are back in coverage.'

export const messageFor = (error: unknown) => sharedMessageFor(error, NO_SIGNAL)

import type { Logger } from 'pino'

/**
 * Anything that can send a text message. The service only knows this interface, so swapping
 * the development logger for a real SMS gateway later changes one line in server.ts.
 */
export interface SmsSender {
  send(phone: string, message: string): Promise<void>
}

/**
 * Development "SMS": prints the message in the API terminal so you can sign in without a
 * phone. In production it NEVER prints the message, because logs are read by more people than
 * the driver and a logged code is a usable code.
 *
 * No real SMS gateway is connected yet; choosing one (and its cost) is a team decision.
 */
export function createLogSmsSender(logger: Logger, revealMessages: boolean): SmsSender {
  return {
    async send(phone, message) {
      if (revealMessages) {
        logger.info({ phone }, `[DEV SMS] ${message}`)
      } else {
        logger.warn({ phone }, 'SMS not sent: no SMS gateway is configured')
      }
    },
  }
}

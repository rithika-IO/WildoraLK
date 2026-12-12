import { pino, type Logger } from 'pino'

/**
 * Structured JSON logger. In development, pino-pretty turns the JSON into readable,
 * coloured lines. In production, raw JSON is kept so Railway can search and filter it.
 */
export function createLogger(level: string, pretty: boolean): Logger {
  return pino({
    level,
    // Never write login tokens or cookies into log files.
    redact: ['req.headers.authorization', 'req.headers.cookie'],
    ...(pretty && {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
      },
    }),
  })
}

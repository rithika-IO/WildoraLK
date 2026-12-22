import {
  emailSchema,
  fieldErrorsFromZod,
  fullNameSchema,
  newPasswordSchema,
} from '@wildoralk/shared'
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { pino } from 'pino'
import { z } from 'zod'
import { loadEnv } from '../config/env.ts'
import { createDb } from '../db/client.ts'
import { createPool } from '../db/pool.ts'
import { AppError } from '../lib/errors.ts'
import { createServices } from '../services.ts'

/**
 * npm run admin:create
 *
 * Creates an admin account. There is deliberately NO admin sign-up page: an attacker cannot
 * make themselves an admin through the website, only someone with access to the server
 * (or, locally, to your terminal and database) can.
 *
 * The password is typed hidden and never passed as a command-line argument, because
 * arguments are saved in shell history and visible to other users in `ps`.
 */

// readline prints everything typed to its output. While `muted`, the output swallows it.
let muted = false
const output = new Writable({
  write(chunk, encoding, done) {
    if (!muted) stdout.write(chunk, encoding as BufferEncoding)
    done()
  },
})
const terminal = createInterface({ input: stdin, output, terminal: true })

async function ask(question: string, hidden = false): Promise<string> {
  stdout.write(question)
  muted = hidden
  const answer = await terminal.question('')
  muted = false
  if (hidden) stdout.write('\n')
  return answer
}

/** Asks until the answer passes the same Zod schema the API uses. */
async function askValid<T>(question: string, schema: z.ZodType<T>, hidden = false): Promise<T> {
  for (;;) {
    const result = schema.safeParse(await ask(question, hidden))
    if (result.success) return result.data
    stdout.write(`  ${Object.values(fieldErrorsFromZod(result.error))[0] ?? 'Invalid.'}\n`)
  }
}

const env = loadEnv()
const pool = createPool(env.DATABASE_URL)

try {
  stdout.write(`Create a WildoraLK admin (${env.NODE_ENV} database)\n\n`)
  const fullName = await askValid('Full name: ', fullNameSchema)
  const email = await askValid('Email: ', emailSchema)
  let password = ''
  for (;;) {
    password = await askValid(
      'Password (hidden, at least 15 characters): ',
      newPasswordSchema,
      true,
    )
    if ((await ask('Type it again: ', true)) === password) break
    stdout.write('  The two passwords are different. Try again.\n')
  }

  const { passwordAuthService } = createServices(createDb(pool), env, pino({ level: 'silent' }))
  const admin = await passwordAuthService.createAdmin({ fullName, email, password })
  stdout.write(`\nAdmin created: ${admin.email} (${admin.userId})\n`)
} catch (error) {
  stdout.write(`\n${error instanceof AppError ? error.message : `Failed: ${String(error)}`}\n`)
  process.exitCode = 1
} finally {
  terminal.close()
  await pool.end()
}

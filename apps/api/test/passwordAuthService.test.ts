import { describe, expect, it } from 'vitest'
import { passwordAuthWorld } from './fakes/passwordAuth.ts'

const ana = { fullName: 'Ana Silva', email: 'ana@example.com', password: 'tea at the yala gate' }
const admin = {
  fullName: 'Admin',
  email: 'admin@wildoralk.test',
  password: 'a long admin passphrase',
}

describe('visitor accounts (V-01, V-02)', () => {
  it('registers a visitor, stores only the hash, and signs them in', async () => {
    const world = passwordAuthWorld()
    const issued = await world.service.registerVisitor(ana)
    expect(issued.session.user).toMatchObject({ role: 'visitor', email: ana.email })
    expect(world.rows[0]?.passwordHash).toBe(`hashed:${ana.password}`)
  })

  it('refuses a second account with the same email', async () => {
    const world = passwordAuthWorld()
    await world.service.registerVisitor(ana)
    await expect(world.service.registerVisitor(ana)).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_TAKEN',
    })
  })

  it('signs in with the right password', async () => {
    const world = passwordAuthWorld()
    await world.service.registerVisitor(ana)
    await expect(world.service.loginVisitor(ana.email, ana.password)).resolves.toBeDefined()
  })

  it('gives the SAME answer for a wrong password and an unknown email', async () => {
    const world = passwordAuthWorld()
    await world.service.registerVisitor(ana)
    const wrongPassword = await world.service.loginVisitor(ana.email, 'nope').catch((e) => e)
    const unknownEmail = await world.service.loginVisitor('who@example.com', 'nope').catch((e) => e)
    for (const error of [wrongPassword, unknownEmail]) {
      expect(error).toMatchObject({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is incorrect.',
      })
    }
  })

  it('still runs a password check for unknown emails, so timing reveals nothing', async () => {
    const world = passwordAuthWorld()
    await world.service.loginVisitor('who@example.com', 'nope').catch(() => undefined)
    expect(world.verifyCalls).toHaveLength(1) // against the throwaway hash
  })

  it('a driver (no password) cannot sign in as a visitor', async () => {
    const world = passwordAuthWorld()
    world.addDriverWithEmail('driver@example.com')
    await expect(world.service.loginVisitor('driver@example.com', 'x')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })
})

describe('admin accounts', () => {
  it('createAdmin makes an admin and audits it', async () => {
    const world = passwordAuthWorld()
    const created = await world.service.createAdmin(admin)
    expect(created.role).toBe('admin')
    expect(world.audit).toEqual([
      { actorId: null, action: 'admin.created', targetId: created.userId },
    ])
  })

  it('admin sign-in works and writes an audit entry', async () => {
    const world = passwordAuthWorld()
    const created = await world.service.createAdmin(admin)
    await world.service.loginAdmin(admin.email, admin.password)
    expect(world.audit.at(-1)).toEqual({
      actorId: created.userId,
      action: 'admin.login',
      targetId: created.userId,
    })
  })

  it("a visitor's correct password does not open the admin console", async () => {
    const world = passwordAuthWorld()
    await world.service.registerVisitor(ana)
    await expect(world.service.loginAdmin(ana.email, ana.password)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })

  it("an admin's password does not sign in to the visitor app", async () => {
    const world = passwordAuthWorld()
    await world.service.createAdmin(admin)
    await expect(world.service.loginVisitor(admin.email, admin.password)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })

  it('a failed admin sign-in writes no audit entry', async () => {
    const world = passwordAuthWorld()
    await world.service.createAdmin(admin)
    await world.service.loginAdmin(admin.email, 'wrong').catch(() => undefined)
    expect(world.audit.map((a) => a.action)).toEqual(['admin.created'])
  })
})

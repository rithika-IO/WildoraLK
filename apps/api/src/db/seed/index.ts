import { BOOKING_WINDOW_DAYS, colomboDate, SESSION_SLOTS } from '@wildoralk/shared'
import { eq, sql } from 'drizzle-orm'
import { loadEnv } from '../../config/env.ts'
import { hashPassword } from '../../lib/password.ts'
import { createDb } from '../client.ts'
import { createPool } from '../pool.ts'
import { SESSION_BLOCK } from '../../modules/sessions/sessions.repository.ts'
import {
  auditLogs,
  driverProfiles,
  operators,
  parkSettings,
  roadSegments,
  safariSessions,
  sessionBookings,
  speciesRules,
  speedZones,
  users,
  vehicles,
} from '../schema/index.ts'
import {
  SEED_IDS,
  seedOperators,
  seedRoadSegments,
  seedSpeciesRules,
  seedSpeedZones,
  seedUsers,
  seedVehicles,
} from './data.ts'

/**
 * Resets the M1 tables and fills them with the fixed development data in data.ts.
 * Run with: npm run db:seed (after npm run db:migrate).
 */
const env = loadEnv()
if (env.NODE_ENV === 'production') {
  console.error('Refusing to seed: NODE_ENV is production. Seeding deletes existing data.')
  process.exit(1)
}

// Every seeded account shares one development password. Override with SEED_PASSWORD in .env.
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'wildora-dev-password'

function toLineStringWkt(coords: readonly (readonly [number, number])[]): string {
  return `LINESTRING(${coords.map(([lon, lat]) => `${lon} ${lat}`).join(', ')})`
}

const pool = createPool(env.DATABASE_URL)
const db = createDb(pool)

try {
  const passwordHash = await hashPassword(SEED_PASSWORD)
  const now = new Date()

  // One transaction: if any insert fails, nothing is changed.
  await db.transaction(async (tx) => {
    // Child tables are listed too; CASCADE would also clear them, but being explicit is clearer.
    await tx.execute(
      sql`TRUNCATE refresh_tokens, login_codes, audit_logs, session_bookings, safari_sessions,
          vehicles, driver_profiles, operators, road_segments, speed_zones, species_rules,
          park_settings, users
          RESTART IDENTITY CASCADE`,
    )

    // Drivers sign in with a one-time code, so only visitors and admins get the dev password.
    await tx.insert(users).values(
      seedUsers.map((user) => ({
        ...user,
        passwordHash: user.role === 'driver' ? null : passwordHash,
      })),
    )
    await tx.insert(operators).values([...seedOperators])
    await tx.insert(vehicles).values([...seedVehicles])

    const { users: U, operators: O, drivers: D, vehicles: V } = SEED_IDS
    await tx.insert(driverProfiles).values([
      {
        driverId: D.approved,
        userId: U.approvedDriver,
        operatorId: O.leopardTrails,
        licenceNo: 'DEMO-LIC-0002',
        jeepPermitNo: 'DEMO-VP-001',
        vehicleId: V.jeep1,
        licenceStatus: 'approved',
        licenceExpiry: '2027-12-31',
        verifiedBy: U.admin,
        verifiedAt: now,
      },
      {
        driverId: D.pending,
        userId: U.pendingDriver,
        operatorId: O.leopardTrails,
        licenceNo: 'DEMO-LIC-0003',
        jeepPermitNo: 'DEMO-VP-002',
        licenceExpiry: '2028-06-30',
      },
      {
        driverId: D.owner,
        userId: U.operatorOwner,
        operatorId: O.leopardTrails,
        licenceNo: 'DEMO-LIC-0004',
        jeepPermitNo: 'DEMO-VP-002',
        vehicleId: V.jeep2,
        licenceStatus: 'approved',
        licenceExpiry: '2027-09-30',
        verifiedBy: U.admin,
        verifiedAt: now,
        conductScore: '92.5', // one past rule break, for demoing the conduct record
      },
      {
        // For demoing D-03's "rejected" state and resubmission (US01 alternate flow).
        driverId: D.rejected,
        userId: U.rejectedDriver,
        licenceNo: 'DEMO-LIC-0006',
        jeepPermitNo: 'DEMO-VP-009',
        licenceStatus: 'rejected',
        statusReason:
          'The jeep permit number does not match any registered jeep. Check the permit and resend.',
        verifiedBy: U.admin,
        verifiedAt: now,
      },
    ])

    await tx.insert(speciesRules).values([...seedSpeciesRules])
    const [rules] = await tx.insert(parkSettings).values({}).returning() // the column defaults
    if (!rules) throw new Error('Park settings were not created')
    await tx.insert(speedZones).values([...seedSpeedZones])
    await tx.insert(roadSegments).values(
      seedRoadSegments.map(({ coords, ...segment }) => ({
        ...segment,
        geom: sql`ST_GeomFromText(${toLineStringWkt(coords)}, 4326)`,
      })),
    )

    // Morning and afternoon sessions for today and the next six days.
    await tx.insert(safariSessions).values(
      Array.from({ length: BOOKING_WINDOW_DAYS }, (_, day) =>
        SESSION_SLOTS.map((slot) => ({
          date: colomboDate(now, day),
          slot,
          block: SESSION_BLOCK,
          // Tomorrow afternoon has one place, so a full session is always there to demo (TC105).
          capacity: day === 1 && slot === 'afternoon' ? 1 : rules.sessionCapacity,
        })),
      ).flat(),
    )

    // Tomorrow: the approved driver has the morning, the owner fills the one-place afternoon.
    const tomorrow = await tx
      .select({ sessionId: safariSessions.sessionId, slot: safariSessions.slot })
      .from(safariSessions)
      .where(eq(safariSessions.date, colomboDate(now, 1)))
    await tx.insert(sessionBookings).values(
      tomorrow.map(({ sessionId, slot }) => ({
        sessionId,
        ...(slot === 'morning'
          ? { driverId: D.approved, vehicleId: V.jeep1 }
          : { driverId: D.owner, vehicleId: V.jeep2 }),
      })),
    )

    await tx.insert(auditLogs).values({
      actorId: U.admin,
      action: 'licence.approved',
      targetTable: 'driver_profiles',
      targetId: D.approved,
      oldValue: { licenceStatus: 'pending' },
      newValue: { licenceStatus: 'approved' },
    })
  })

  console.log('Seed complete. Visitors and admins use the dev password; drivers sign in by phone.')
  for (const user of seedUsers) {
    console.log(`  ${user.role.padEnd(8)} ${user.role === 'driver' ? user.phone : user.email}`)
  }
} catch (error) {
  console.error('Seed failed:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}

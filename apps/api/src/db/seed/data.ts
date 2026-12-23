/**
 * Drivers have no password (they sign in with phone + one-time code); visitors and admins do.
 *
 * Fixed development data. Everything here is DUMMY data (allowed by the module leader):
 * names, licence numbers and plates are invented and marked "demo". Fixed UUIDs mean every
 * teammate gets identical rows, so API examples and bug reports can refer to the same IDs.
 */

export const SEED_IDS = {
  users: {
    admin: '00000000-0000-4000-8000-000000000001',
    approvedDriver: '00000000-0000-4000-8000-000000000002',
    pendingDriver: '00000000-0000-4000-8000-000000000003',
    operatorOwner: '00000000-0000-4000-8000-000000000004',
    visitor: '00000000-0000-4000-8000-000000000005',
    rejectedDriver: '00000000-0000-4000-8000-000000000006',
  },
  operators: {
    leopardTrails: '00000000-0000-4000-8000-000000000101',
    palatupanaSafari: '00000000-0000-4000-8000-000000000102',
  },
  drivers: {
    approved: '00000000-0000-4000-8000-000000000201',
    pending: '00000000-0000-4000-8000-000000000202',
    owner: '00000000-0000-4000-8000-000000000203',
    rejected: '00000000-0000-4000-8000-000000000204',
  },
  vehicles: {
    jeep1: '00000000-0000-4000-8000-000000000301',
    jeep2: '00000000-0000-4000-8000-000000000302',
    jeep3: '00000000-0000-4000-8000-000000000303',
  },
  zones: {
    south: '00000000-0000-4000-8000-000000000401',
    coast: '00000000-0000-4000-8000-000000000402',
    central: '00000000-0000-4000-8000-000000000403',
  },
} as const

const { users: U, operators: O, vehicles: V, zones: Z } = SEED_IDS

export const seedUsers = [
  {
    userId: U.admin,
    role: 'admin',
    fullName: 'Admin User (demo)',
    email: 'admin@wildoralk.test',
    phone: null,
  },
  {
    userId: U.approvedDriver,
    role: 'driver',
    fullName: 'Nimal Perera (demo)',
    email: 'driver.approved@wildoralk.test',
    phone: '+94770000002',
  },
  {
    userId: U.pendingDriver,
    role: 'driver',
    fullName: 'Kasun Silva (demo)',
    email: 'driver.pending@wildoralk.test',
    phone: '+94770000003',
  },
  {
    userId: U.operatorOwner,
    role: 'driver',
    fullName: 'Saman Jayasuriya (demo)',
    email: 'owner@wildoralk.test',
    phone: '+94770000004',
  },
  {
    userId: U.visitor,
    role: 'visitor',
    fullName: 'Visitor User (demo)',
    email: 'visitor@wildoralk.test',
    phone: null,
  },
  {
    // Signed up through the app (D-01), so no email; the admin rejected the licence.
    userId: U.rejectedDriver,
    role: 'driver',
    fullName: 'Ruwan Fernando (demo)',
    email: null,
    phone: '+94770000006',
  },
] as const

export const seedOperators = [
  {
    operatorId: O.leopardTrails,
    ownerUserId: U.operatorOwner,
    name: 'Yala Leopard Trails (demo)',
    permitNo: 'DEMO-OP-001',
    status: 'active',
  },
  {
    operatorId: O.palatupanaSafari,
    ownerUserId: U.operatorOwner,
    name: 'Palatupana Safari Co. (demo)',
    permitNo: 'DEMO-OP-002',
    status: 'pending',
  },
] as const

export const seedVehicles = [
  {
    vehicleId: V.jeep1,
    operatorId: O.leopardTrails,
    regNo: 'DEMO-JP-001',
    permitNo: 'DEMO-VP-001',
    seats: 6,
  },
  {
    vehicleId: V.jeep2,
    operatorId: O.leopardTrails,
    regNo: 'DEMO-JP-002',
    permitNo: 'DEMO-VP-002',
    seats: 6,
  },
  {
    vehicleId: V.jeep3,
    operatorId: O.palatupanaSafari,
    regNo: 'DEMO-JP-003',
    permitNo: 'DEMO-VP-003',
    seats: 8,
  },
] as const

/** Initial values chosen by the team for development; to be refined with real guidance. */
export const seedSpeciesRules = [
  { species: 'Leopard', defaultCap: 5, viewMinutes: 10, sensitive: true },
  { species: 'Sloth bear', defaultCap: 4, viewMinutes: 8, sensitive: true },
  { species: 'Asian elephant', defaultCap: 8, viewMinutes: 10, sensitive: false },
  { species: 'Mugger crocodile', defaultCap: 10, viewMinutes: 5, sensitive: false },
] as const

export const seedSpeedZones = [
  { zoneId: Z.south, name: 'Block 1 south', speedLimit: 25 },
  { zoneId: Z.coast, name: 'Block 1 coast', speedLimit: 25 },
  { zoneId: Z.central, name: 'Block 1 central', speedLimit: 20 },
] as const

/**
 * APPROXIMATE demo geometry inside Yala Block 1, NOT surveyed road data. Replace with real
 * OpenStreetMap road data when the sightings and GPS modules need accurate segments.
 * Coordinates are [longitude, latitude].
 */
export const seedRoadSegments = [
  {
    name: 'Palatupana entrance road (demo)',
    zoneId: Z.south,
    coords: [
      [81.403, 6.276],
      [81.41, 6.284],
      [81.418, 6.291],
    ],
  },
  {
    name: 'Coastal track (demo)',
    zoneId: Z.coast,
    coords: [
      [81.418, 6.291],
      [81.432, 6.296],
      [81.447, 6.302],
    ],
  },
  {
    name: 'Inland waterhole loop (demo)',
    zoneId: Z.central,
    coords: [
      [81.418, 6.291],
      [81.421, 6.305],
      [81.429, 6.318],
    ],
  },
] as const

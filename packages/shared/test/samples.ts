import type { ParkPack } from '../src/index.ts'

// Sample data for tests in any workspace: import it from '@wildoralk/shared/test-samples'.
// Never import this in an app.

const SAMPLE_ZONE = '00000000-0000-4000-8000-000000000402'
export const SAMPLE_ROAD = '00000000-0000-4000-8000-000000000601'
/** A small, valid park pack with one road. The species is Sinhala: 1 letter is not 1 byte. */
export const samplePack: ParkPack = {
  park: 'yala-block-1',
  format: 1,
  version: 3,
  settings: { sightingExpiryMinutes: 45, outOfTurnMetres: 200 },
  roads: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [81.51, 6.36],
            [81.52, 6.37],
          ],
        },
        properties: { segmentId: SAMPLE_ROAD, name: 'Coastal track', zoneId: SAMPLE_ZONE },
      },
    ],
  },
  zones: [{ zoneId: SAMPLE_ZONE, name: 'Block 1 coast', speedLimit: 25 }],
  species: [{ species: 'කොටියා', defaultCap: 5, viewMinutes: 10, sensitive: true }],
  signal: { type: 'FeatureCollection', features: [] },
}

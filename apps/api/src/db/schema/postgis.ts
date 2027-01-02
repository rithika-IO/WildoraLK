import { customType } from 'drizzle-orm/pg-core'

/**
 * PostGIS geometry columns that Drizzle does not provide out of the box.
 *
 * SRID 4326 = WGS 84, the latitude/longitude system that phone GPS uses.
 * Values are written with SQL such as ST_GeomFromText('LINESTRING(lon lat, ...)', 4326)
 * or ST_SetSRID(ST_MakePoint(lon, lat), 4326) and read back with ST_AsGeoJSON(...).
 * Note: WKT and GeoJSON put LONGITUDE first.
 */
export const lineString = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'geometry(LineString, 4326)'
  },
})

export const point = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'geometry(Point, 4326)'
  },
})

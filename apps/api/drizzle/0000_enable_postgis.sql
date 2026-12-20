-- Hand-written migration (generated with drizzle-kit generate --custom).
-- PostGIS must exist before any geometry column is created. The local Docker image already
-- enables it, but a fresh hosted database (e.g. Railway) may not, so we never rely on that.
CREATE EXTENSION IF NOT EXISTS postgis;

# WildoraLK

WildoraLK (wildoralk.com) is a student project for the Agile Team Project module at the Informatics Institute of Technology (IIT), Sri Lanka, affiliated with the University of Westminster. It explores a fairer way for licensed safari drivers to share leopard sightings in Yala National Park, so that a few jeeps view at a time and the rest wait their turn, instead of dozens racing to the same spot. It is still being designed and is not available to use yet.

## Repository layout

This is an npm workspaces monorepo. Each folder under `apps/` and `packages/` is its own workspace with its own `package.json`, and they all share one `node_modules` and one `package-lock.json` at the root.

```
apps/landing       Public landing page on wildoralk.com (Vite + React)
apps/api           Core API (Express 5 + TypeScript), one folder per module
apps/driver        Driver app (Expo / React Native, Expo Router)
apps/visitor       Visitor web app (React + Vite + Tailwind)
apps/admin         Internal admin console (React + Vite + Tailwind)
packages/shared    Zod schemas, types, constants and the typed API client
packages/ui        Shared theme and React components for the web apps
infra/             Docker Compose for the local PostGIS database
tsconfig.base.json Shared TypeScript rules that every workspace extends
```

Planned: `services/ml` (FastAPI) and `services/simulator` (Python).

New to the repo? Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Getting started

Requires Node.js 24 (see `.nvmrc`) and Docker Desktop.

```bash
npm install            # installs every workspace from the root
cp .env.example .env   # local settings (first time only)
npm run db:up          # starts PostGIS in Docker on localhost:5433
npm run db:migrate     # creates or updates the tables
npm run db:seed        # fills the tables with fixed demo data (resets M1 tables)
npm run dev:api        # runs the API on http://localhost:4000 (docs at /docs)
npm run dev:visitor    # visitor web app on http://localhost:5173
npm run dev:admin      # admin console on http://localhost:5174
npm run dev:driver     # driver app via Expo Go
npm run dev:landing    # runs the landing page locally
npm test               # runs all automated tests
npm run typecheck      # type-checks every workspace
npm run lint           # lints every workspace
npm run format:check   # checks Prettier formatting
```

Other database commands: `npm run db:down` (stop), `npm run db:logs` (follow logs), `npm run db:reset` (delete all local data and start fresh), `npm run db:studio` (browse tables in Drizzle Studio).

## Database changes

The schema lives in `apps/api/src/db/schema/` (one file per area). To change it:

1. Edit or add a schema file (and export it from `schema/index.ts`).
2. Run `npm run db:generate` to create a new SQL migration in `apps/api/drizzle/`.
3. Read the generated SQL, then run `npm run db:migrate`.
4. Commit the schema change and the migration together. Never edit a migration that is already on `main`; add a new one instead.

## Seed accounts

`npm run db:seed` creates these accounts (all dummy data). They share the development password `wildora-dev-password`, which can be changed with `SEED_PASSWORD` in `.env`.

| Email                          | Role    | Notes                                            |
| ------------------------------ | ------- | ------------------------------------------------ |
| admin@wildoralk.test           | admin   | Approves licences                                |
| driver.approved@wildoralk.test | driver  | Approved licence, has a booking tomorrow morning |
| driver.pending@wildoralk.test  | driver  | Licence waiting for admin approval               |
| owner@wildoralk.test           | driver  | Owns both demo operators                         |
| visitor@wildoralk.test         | visitor |                                                  |

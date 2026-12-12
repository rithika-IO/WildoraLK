# WildoraLK

WildoraLK (wildoralk.com) is a student project for the Agile Team Project module at the Informatics Institute of Technology (IIT), Sri Lanka, affiliated with the University of Westminster. It explores a fairer way for licensed safari drivers to share leopard sightings in Yala National Park, so that a few jeeps view at a time and the rest wait their turn, instead of dozens racing to the same spot. It is still being designed and is not available to use yet.

## Repository layout

This is an npm workspaces monorepo. Each folder under `apps/` and `packages/` is its own workspace with its own `package.json`, and they all share one `node_modules` and one `package-lock.json` at the root.

```
apps/landing       Public landing page on wildoralk.com (Vite + React)
apps/api           Core API (Express 5 + TypeScript), one folder per module
packages/shared    Types and constants shared by the API and all apps
infra/             Docker Compose for the local PostGIS database
tsconfig.base.json Shared TypeScript rules that every workspace extends
```

Planned next: `apps/driver` (Expo), `apps/visitor` and `apps/admin` (React + Vite), and `services/ml` (FastAPI).

## Getting started

Requires Node.js 24 (see `.nvmrc`) and Docker Desktop.

```bash
npm install            # installs every workspace from the root
cp .env.example .env   # local settings (first time only)
npm run db:up          # starts PostGIS in Docker on localhost:5433
npm run dev:api        # runs the API on http://localhost:4000 (try /health)
npm run dev:landing    # runs the landing page locally
npm test               # runs all automated tests
npm run typecheck      # type-checks every workspace
npm run lint           # lints every workspace
npm run format:check   # checks Prettier formatting
```

Other database commands: `npm run db:down` (stop), `npm run db:logs` (follow logs), `npm run db:reset` (delete all local data and start fresh).

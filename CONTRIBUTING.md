# Contributing to WildoraLK

How the SE08 team works in this repository. Read this once before your first pull request.

## 1. First-time setup

Requirements: Node.js 24 (`node -v`), Docker Desktop (running), Git. For the driver app, the Expo Go app on your phone.

```bash
git clone https://github.com/rithika-IO/WildoraLK.git
cd WildoraLK
npm install
cp .env.example .env
npm run db:up && npm run db:migrate && npm run db:seed
npm test
```

Then run the part you work on (each in its own terminal):

| Command               | Opens                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `npm run dev:api`     | API on http://localhost:4000, docs at http://localhost:4000/docs |
| `npm run dev:visitor` | Visitor web app on http://localhost:5173                         |
| `npm run dev:admin`   | Admin console on http://localhost:5174                           |
| `npm run dev:driver`  | Expo dev server; scan the QR code with Expo Go                   |

Web apps and the driver app each have a `.env.example`; copy it to `.env` in the same folder. The driver app needs your computer's Wi-Fi IP address, not `localhost` (see `apps/driver/.env.example`).

## 2. Who owns what

| Module                                         | Owner    | Main folders                                                                       |
| ---------------------------------------------- | -------- | ---------------------------------------------------------------------------------- |
| M1 Access, sessions, admin console             | Rithika  | `apps/api/src/modules/{auth,sessions,admin}`, `apps/admin`                         |
| M2 Sightings and queue engine                  | M2 owner | `apps/api/src/modules/{sightings,queue}`, driver queue screens                     |
| M3 GPS, offline sync, conduct, simulator, ML 2 | M3 owner | `apps/driver` (location/offline), `apps/api/src/modules/conduct`, `services/`      |
| M4 Visitor trip companion                      | M4 owner | `apps/visitor` (trip pages, PWA/offline)                                           |
| M5 Visitor discovery and booking, ML 1         | M5 owner | `apps/visitor` (operators, booking), `apps/api/src/modules/booking`, `services/ml` |

Shared code (`packages/shared`, `packages/ui`, `apps/api/src/app.ts`, `infra/`, `.github/`) affects everyone: mention changes there in the team chat before opening the PR.

## 3. Daily workflow

1. Pick your Trello card and move it to **In progress**.
2. Update `main` and branch from it:
   ```bash
   git switch main && git pull
   git switch -c feat/m2-sighting-report   # type/module-short-description
   ```
   Types: `feat` (new feature), `fix` (bug), `chore` (setup), `docs`, `test`, `refactor`, `ci`.
3. Commit small, working steps using [Conventional Commits](https://www.conventionalcommits.org/):
   `feat(sightings): validate sighting location inside the park`
4. Before pushing: `npm run lint && npm run typecheck && npm test`
5. Push and open a pull request into `main`. Fill in the template and link the Trello card.
6. One teammate reviews and approves; CI must be green. Then merge (do not delete the branch).
7. Move the Trello card to **Done**.

**Rules on `main`:** no direct pushes, no force pushes, every change goes through a reviewed pull request. Keep pull requests small (ideally under about 400 changed lines) so they can be reviewed properly.

## 4. Changing the database

Only through migrations, never by editing tables by hand:

1. Add or edit your module's schema file in `apps/api/src/db/schema/` and export it from `index.ts`.
2. `npm run db:generate`, then read the SQL it created in `apps/api/drizzle/`.
3. `npm run db:migrate` to apply it locally.
4. Commit the schema file and the migration together.

Never edit a migration that is already on `main`. CI fails if the schema and the migrations disagree.

## 5. Adding an API endpoint

Follow the `health` module (`apps/api/src/modules/health/`): `routes -> controller -> service -> repository`.

1. Define request and response shapes as Zod schemas in `packages/shared/src/schemas/`.
2. Use them to validate requests in the API and to type responses.
3. Add the path to `apps/api/src/openapi/document.ts` so it appears at `/docs`.
4. Add a function for it to the client in `packages/shared/src/api/client.ts`, so every app calls it the same way.
5. Write tests (see `apps/api/test/`).

## 6. Secrets

Never commit `.env` files, passwords, API keys or tokens. Only `.env.example` files with placeholder values are committed. Anything in a web or mobile app's `.env` is visible to users, so secrets belong only in the API's environment. If you commit a secret by mistake, tell the team immediately: it must be revoked, not just deleted.

## 7. Getting help

Stuck for more than about an hour? Post in the team chat with what you tried and the exact error message.

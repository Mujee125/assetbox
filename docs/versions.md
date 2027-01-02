# Versions and environment (locked)

Recorded Sun Dec 27, 2026 from `npm ls --depth=0` and the setup session.
Rule: **no `npm update`, no upgrades, no `--force`** during the four sprints.
Rule: `npm audit` must show **0 vulnerabilities** in `server/` and `client/` at the start and end of every sprint.
If a new advisory appears: do not run `npm audit fix`. Write it in the sprint log and ask for a decision.
New packages need approval first, and are installed with `save-exact` (already set in both `.npmrc` files).

## Environment

| Item | Value |
|---|---|
| OS / shell | Windows, Git Bash |
| Node.js | v24.14.1 (`.nvmrc` = 24) |
| npm / git | npm 10.8.2 / git 2.50.1.windows.1 |
| PostgreSQL (ours) | 19.0, **port 5434**, installed under `D:\PostgreSQL\assetbox` |
| Databases | `assetbox` (dev), `assetbox_test` (tests) |
| Do not touch | `HMS-PostgreSQL` service on port 5432 (belongs to another app) |
| Repo | github.com/Mujee125/assetbox, branch `main` |

Dev `DATABASE_URL` uses `localhost:5434`. The test URL is the same with `assetbox_test`.
In every new Git Bash window `psql` needs `~/.bashrc` loaded (or run `export PATH="/d/PostgreSQL/assetbox/bin:$PATH"`), and always pass `-p 5434`.

## Server (`server/`, CommonJS style, no `"type"` field)

| Package | Version | Note |
|---|---|---|
| express | 5.3.0 | Express 5 |
| @prisma/client / prisma | 6.19.3 | Prisma 6 classic: `prisma-client-js`, **no** `prisma.config.ts` |
| zod | 4.6.7 | Zod 4 (Zod 3 has a high advisory) |
| jsonwebtoken | 9.0.3 | HS256 only |
| bcrypt | 6.0.0 | async API only |
| helmet | 9.0.0 | |
| cors | 2.8.6 | |
| express-rate-limit | 8.7.6 | |
| dotenv | 18.0.10 | |
| node-cron | 4.6.2 | |
| nodemailer | 11.4.0 | ships its own types |
| typescript | 5.9.3 | |
| tsx | 4.23.16 | dev runner |
| vitest | 5.1.2 | ESM-only, so the config file is `vitest.config.mts` |
| supertest | 7.3.2 | |
| eslint / @eslint/js | 10.17.0 / 10.0.1 | flat config, `defineConfig` from `eslint/config` |
| typescript-eslint | 8.77.0 | |
| @types/node | 24.19.5 | |
| @types/express | 5.0.6 | |
| @types/cors, bcrypt, jsonwebtoken, supertest | 2.8.19, 6.0.0, 9.0.10, 7.2.1 | `@types/nodemailer` was removed |

**package.json overrides (security):** `effect` = 3.22.6 and `deepmerge-ts` = 8.0.0.
These patch advisories inside the Prisma 6 CLI. Prisma was never tested with them, so `prisma migrate dev` is the real proof (Sprint 1 Day 2). If migrate fails: `npm pkg delete overrides`, `npm install`, then ask for help (fallback: Prisma 7.10.1).
Remove the overrides when Prisma 6 ships a fix or when we upgrade Prisma.

## Client (`client/`, ES modules)

| Package | Version |
|---|---|
| react / react-dom | 19.3.1 |
| react-router | 7.18.8 (import from `"react-router"`) |
| @tanstack/react-query | 5.108.11 |
| axios | 1.23.0 |
| react-hook-form | 7.94.0 |
| @hookform/resolvers | 7.0.29 |
| zod | 4.6.7 |
| tailwindcss / @tailwindcss/vite | 4.3.5 (no config file, CSS is `@import "tailwindcss";`) |
| vite | 8.4.5 |
| vitest | 5.1.2 |
| @vitejs/plugin-react | 6.3.1 |
| typescript | 6.0.3 (allowed by typescript-eslint range `<6.1.0`) |
| eslint / @eslint/js | 10.17.0 / 10.0.1 |
| typescript-eslint | 8.76.0 |
| eslint-plugin-react-hooks / react-refresh | 7.1.1 / 0.5.8 |
| globals | 17.15.0 |
| @types/react / react-dom / node | 19.3.4 / 19.3.0 / 26.6.12 |

## Known differences (on purpose)
- Server TypeScript is 5.9.3, client is 6.0.3. Both pass typecheck.
- React Router 7 is pinned although 8 exists. Reason: all our samples are for 7.
- Prisma 6 is pinned although 7 and 8 exist. Reason: no driver adapter needed.

## Proven in Sprint 1
1. `prisma migrate dev` works with the overrides, with no drift (Day 2).
2. The raw-SQL partial and expression indexes work on PostgreSQL 19 (Day 2, database rule tests).
3. `@hookform/resolvers` 7 works with Zod 4 and `react-hook-form`: the forms typecheck, build and were used by hand.
4. The `helmet` 9, `express-rate-limit` 8 and `vitest` 5 options we use typecheck and the tests pass.

## Sprint 1 notes
- Client `vitest` is for pure-function tests only (no jsdom or Testing Library).
- `jsonwebtoken`: we keep an explicit `iat`.
- The server tests passed with the default zone, `TZ=UTC` and `TZ=America/Los_Angeles` (Day 7, Windows).

## Syntax notes (Zod 4, Express 5, TanStack Query 5)
| Topic | Use |
|---|---|
| Strict body | `z.strictObject({...})` |
| Email | `z.email()` (trim and lowercase first, then validate) |
| Error list | `error.issues` |
| Express 5 | `req.query` is read-only (use `res.locals.validated`); catch-all 404 via `app.use("/api", handler)`, not `app.get("*")` |
| TanStack Query 5 | object form `useQuery({ queryKey, queryFn })`; `isPending`; `placeholderData: keepPreviousData` |

## Fresh clone
```bash
cd server && npm ci
cd ../client && npm ci
```
`npm ci` installs exactly what the lockfile says and fails if `package.json` and the lockfile disagree.

## Future work (README)
Prisma 7 or newer, React Router 8, TypeScript 7 (after `typescript-eslint` supports it), removing the two overrides.
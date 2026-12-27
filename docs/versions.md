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
| npm / git | (run `npm -v` and `git --version`, write them here) |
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

## Not proven yet (check when you reach it)
1. `prisma migrate dev` with the overrides (Sprint 1 Day 2).
2. Raw-SQL partial and expression indexes on PostgreSQL 19 (Sprint 1 Day 2).
3. `@hookform/resolvers` 7 with Zod 4 and `react-hook-form` types (first form, Sprint 1 Day 4). If the import or types fail, paste the error.
4. Option names in `helmet` 9, `express-rate-limit` 8 and `vitest` 5 may differ from older examples. TypeScript will report any mismatch. Don't copy code from old blog posts without typechecking it.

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
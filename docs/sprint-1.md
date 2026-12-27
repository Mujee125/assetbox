# Sprint 1: Secure Foundation, Auth, Categories and Assets

**Dates:** Mon Dec 28, 2026 to Sun Jan 3, 2027 (Module 1 deadline: Jan 3)
**Points:** 20 (TS1 4, US1 6, US13 2, US2 5, US3 3)
**Process:** Solo Scrum. Mentor = Product Owner. Daily 5-minute self stand-up written in the log at the bottom.
**Sprint goal:** By Jan 3 an Admin can log in, manage categories, and create, edit, search and delete assets, on a secure and tested foundation. Employees can log in and browse assets with a limited field set.

---

## 1. Before Day 1 (Sun Dec 27)

- [ ] Final docs committed (replace the old untracked drafts): `CLAUDE.md`, `docs/product-backlog.md`, `docs/sprint-1.md` to `docs/sprint-4.md`, `docs/versions.md`.
- [ ] Mentor defaults sent as information ("we proceed with these unless you object"): admin-only handout, Mailtrap, deactivation blocked with open checkouts, due date 23:59:59 PKT, reminder every 3 days, extend allowed (max 365 days), approved packages, deployment on Netlify, Render and Neon.
- [ ] GitHub Project board, labels, 4 milestones and the Sprint 1 issues exist (create the Sprint 1 issues first; the others can follow during the week).
- [ ] `git status` is clean. `npm audit` shows 0 vulnerabilities in `server/` and `client/`.

## 2. Capacity and honesty

20 points is a guess, not a promise. This sprint measures your real velocity, which decides the Sprint 2 plan (18 or more: as written; 14 to 17: drop the US7 UI; below 14: tell the mentor). The accepted security fixes add about a quarter more work, but Day 1 is lighter because the installs are done. Day 6 is the risk day. If the Day 2, 3 or 5 checkpoints show you are behind, use the scope guard (section 12) instead of working all night.

**Branch rule:** from Day 1 every code change goes through a `feat/...` or `fix/...` branch and a self-reviewed pull request (the setup commits went straight to `main`, that was the last time). Docs-only commits may go straight to `main`.

---

## 3. Decisions for this sprint

(rule) means it must also be in `CLAUDE.md`. Items 1 to 8 are already accepted. Items 9 to 11 are new; object if you disagree.

**Security and auth**
1. (rule) **Change-password returns a fresh token** (H1). The server sets `passwordChangedAt = now` and signs the new token with `iat = floor(now / 1000)`, so it is accepted and every older token is rejected. The client swaps the token through the token module.
2. (rule) **Login limiter counts failed attempts only** (H2): 10 per 15 min per IP, `skipSuccessfulRequests`, never counts `OPTIONS`. A separate limiter on `change-password`, same size, keyed by user id. Known limitation: one attacker can lock out an office sharing an IP for 15 minutes (per-account limiting would allow targeted lockout, so we accept this and record it).
3. (rule) **Login always runs bcrypt before checking `isActive`** (M1): real hash if the user exists, otherwise the dummy hash (same cost, built before the server listens). Login password length 1 to 72 bytes (outside gives the generic 401, no policy leak). The 8 to 72 byte rule applies only when setting a password. A password containing a NUL character is rejected on set (bcrypt stops at NUL).
4. (rule) **Wrong current password on change-password returns 400** with a field error, never 401 (R3), because the client's 401 handler logs the user out. It counts toward the change-password limiter. A new password equal to the current one is also 400.
5. (rule) **`authenticate` is strict** (R4, O2): header must be exactly `Bearer <token>`; `sub` must be an integer from 1 to 2147483647 (otherwise 401, never a 500); HS256 only; one primary-key lookup selecting only `id, role, isActive, mustChangePassword, passwordChangedAt`; a database error is a 503, not a 401.
6. (rule) **Route structure replaces a path whitelist** (H6). The `/auth` router uses only `authenticate` (plus its limiters). Every other router is mounted with `authenticate`, then `requirePasswordChanged`, then (where needed) `requireRole`. No code compares request paths. The route-matrix test (created this sprint) proves it.

**Data and rules**
7. (rule) **Condition has one owner** (H4). `PUT /assets/:id` rejects `condition`, `status` and `assetTag` (400). On create, `GOOD` or `FAIR` gives an `AVAILABLE` asset; `DAMAGED` or `NEEDS_REPAIR` requires notes (1 to 500 chars) and gives `UNDER_REPAIR`. Create always writes an initial `ConditionLog` (`checkoutId` null, `recordedById` = admin, notes copied from the asset's notes), in the same transaction as the tag generation.
8. (rule) **Employees never see RETIRED assets** (H7): list and detail are scoped inside the query to `isDeleted = false AND status != RETIRED`. A retired asset is a 404 for employees.
9. (rule) **Text helper** (H5): one Zod helper for every text field: trim, max length, no control characters (single-line fields allow none; notes allow tab and newline), blank becomes `null` for optional fields. PostgreSQL rejects NUL, so this prevents 500s.
10. (rule) **Money and dates** (M2, M3): `purchasePrice` is a decimal **string** matching `^\d{1,8}(\.\d{1,2})?$` in and out (output via `toFixed(2)`), never `Number` math. `purchaseDate` is built as UTC midnight and returned as `YYYY-MM-DD` from UTC getters; "not in the future" compares with `todayPKT`.
11. **Dev seed accounts have `mustChangePassword = false`** (development convenience; automated tests cover the forced-change flow).

**Other accepted rules** (apply in code): services take `now` as a parameter, defaulting to `new Date()` (M5). Id params use a regex then a number: digits only, 1 to 2147483647 (`z.coerce.number()` accepts `1e3` and blanks, so do not use it). Every list is paginated or capped. Unknown query keys give 400, and repeated keys (`?page=1&page=2`) give 400. A page past the end returns an empty list. Each service catches P2002 itself and returns its own message (R12). `/api/health` never touches the database (M10). `no-store` on every `/api` response. A database connection failure is 503 `SERVICE_UNAVAILABLE`.

---

## 4. Day-by-day plan

### Day 1, Mon Dec 28: Cleanup and shared foundation (TS1)
Branch: `feat/ts1-foundation`.
- [ ] Sprint planning: read this file, move the 5 stories to "Sprint 1" on the board.
- [ ] Cleanup: delete template demo files (`client/src/assets/*`, `client/public/*`, `client/src/App.css`, `client/README.md`); root `README.md` = one-liner "AssetBox: Office Equipment & Check-Out Tracker (FSD-15)".
- [ ] `.gitignore`: confirm `.env.test.example` is not hidden by the `.env.*` pattern (add `!.env.example` and `!.env.test.example` exceptions if needed).
- [ ] `config/env.ts` (section 6): pure `parseEnv(raw)` plus `loadEnv()`; tests call `parseEnv`.
- [ ] Utils with unit tests: `AppError`, `response` (envelope), `dates` (strict `YYYY-MM-DD`, `endOfDayPKT`, `todayPKT`, `startOfPktDay`, whole-day difference), `pagination`, `escapeLike`, `normalizeEmail`, text helper, `idParam`, `logger`, `safety` (`assertSafeTestTarget`, `assertSafeSeedTarget`).
- [ ] `middleware/errorHandler.ts` with all mappings (section 7), JSON 404 for unknown `/api` routes, `requestId`.
- [ ] `middleware/validate.ts` (`res.locals.validated`, undefined body treated as invalid), `noStore`, `requestLogger`.
- [ ] `createApp()` factory with the middleware order in section 7; `server.ts` with `PORT` from env, no host passed to `listen`, process handlers and graceful shutdown.
- [ ] ESLint rules: server `no-console` (except `scripts/`); client rules in section 8.
- [ ] Update `tests/health.test.ts` to use `createApp()`. Write the preflight, `no-store`, JSON 404, malformed JSON, 413 and no-body tests.
- [ ] Record Day 1 decisions in the log.

**End of day:** both apps run, health returns success, lint, typecheck and tests pass.

### Day 2, Tue Dec 29: Database (TS1)
Branch: `feat/ts1-database`.
- [ ] `assetbox` and `assetbox_test` already exist (setup). Confirm both open with `psql -p 5434`.
- [ ] `schema.prisma` from `CLAUDE.md` plus the O1 indexes: `Notification @@index([userId, isRead, createdAt])`, `ConditionLog @@index([assetId, createdAt])`. Named relations `Borrower` and `Processor`. No `CheckoutStatus` enum. No `prisma.config.ts`. Prisma client singleton in `src/db/prisma.ts` (never enable query logging).
- [ ] `migrate dev --create-only --name init_indexes`, add the raw SQL (section 5), `migrate dev`, confirm no drift. **This command is the real proof of the Prisma overrides** (`effect`, `deepmerge-ts`); if it fails, stop and tell me.
- [ ] Verify the indexes exist (`\d "Checkout"`, `\d "Asset"`, `\d "Category"`).
- [ ] `package.json` seed entry (`tsx prisma/seed.ts`); `tsconfig.json` includes `prisma/` and `scripts/` for typecheck, `tsconfig.build.json` excludes them (R18).
- [ ] Idempotent dev seed (`upsert`): `admin@assetbox.local`, `employee@assetbox.local`, 5 categories. It calls `assertSafeSeedTarget(url, { allowRemote: false })` first. The two user passwords live only in the seed file.
- [ ] Test infrastructure (section 9): `.env.test.example`, `.env.test` (untracked), Vitest `globalSetup`, `fileParallelism: false`, `tests/setup.ts`, `deleteMany` reset helper.
- [ ] DB tests: duplicate serial in a different case fails; same serial allowed after the first asset is soft-deleted; duplicate category in a different case fails; negative price rejected by the CHECK; `assertSafe*` tricky URLs.
- [ ] ER diagram in Mermaid: `docs/er-diagram.md` (renders on GitHub).

**Checkpoint 1 (end of Day 2):** schema, migrations, seed, test setup done and tests green. If not, Day 3 starts by finishing this and scope guard step 1 applies.

### Day 3, Wed Dec 30: Auth API (US1 backend)
Branch: `feat/us1-auth-api`.
- [ ] `auth` module: schemas, service, controller, routes. Limiters created inside `createApp()` (R9).
- [ ] Login (decision 3), `GET /auth/me`, `PATCH /auth/change-password` (decisions 1 and 4).
- [ ] `authenticate`, `requirePasswordChanged`, `requireRole` (decisions 5 and 6). Mount structure in `app.ts`.
- [ ] Create `tests/routeMatrix.test.ts` (method, path, allowed roles) with the auth routes, health and a placeholder protected route; later stories add rows.
- [ ] Auth tests (section 10), forged tokens signed directly with `jsonwebtoken`.
- [ ] Measure login time with `BCRYPT_ROUNDS=12` locally and write it in the log.

**Checkpoint 2 (end of Day 3):** all auth tests green. Do not move on with failing auth tests.

### Day 4, Thu Dec 31: Auth UI and categories (US1 frontend, US13)
Branches: `feat/us1-auth-ui`, `feat/us13-categories`.
- [ ] Client foundation (section 8): `lib/token.ts`, single Axios instance, React Query defaults, `AuthProvider` with `/auth/me` bootstrap, `ProtectedRoute`, `RoleRoute`, safe return path, multi-tab sync, layout with nav and logout.
- [ ] Login page (React Hook Form and Zod, generic error text). Change-password page shown when `mustChangePassword` (swaps in the fresh token).
- [ ] Categories API: list (employees may read, capped at 200), create, rename, delete, with rules (decision list in section 11) and tests.
- [ ] Categories page with confirm-delete and clear error messages (can slip to Day 6).

### Day 5, Fri Jan 1: Asset API (US2 backend)
Branch: `feat/us2-assets-api`.
- [ ] Asset schemas (decisions 7, 9, 10): strict objects, price string, dates, text helper, category pre-check (400 if the category does not exist).
- [ ] `POST /assets` with transactional tag and the initial condition log.
- [ ] `GET /assets/:id` with admin and employee field sets (decision 8).
- [ ] `PUT /assets/:id` (omitted = unchanged; null or blank clears an optional field; empty body is 400; conditional on `isDeleted: false`, then a follow-up select in the same transaction).
- [ ] `DELETE /assets/:id` conditional soft delete (`count === 0`: re-read, 404 or 409).
- [ ] Add all asset and category routes to the route matrix.
- [ ] Asset tests (section 10).

**Checkpoint 3 (end of Day 5):** asset API tests green. If behind, apply scope guard step 2 and push UI work to Day 6.

### Day 6, Sat Jan 2: Asset UI, search and list (US2 frontend, US3)
Branches: `feat/us2-assets-ui`, `feat/us3-search`.
- [ ] `GET /assets` with filters, search, pagination, stable order, `meta.total`, employee scoping inside `where`. Slim `select`; `findMany` and `count` in `Promise.all`.
- [ ] US3 tests.
- [ ] UI: asset list (debounced search 300 ms, filters, pagination, empty, loading and error states, `placeholderData: keepPreviousData`), create and edit form, detail page, delete dialog, role-based fields.
- [ ] Categories page if it slipped from Day 4.
- [ ] Responsive pass on login, categories, asset list and asset form at about 375 px.

### Day 7, Sun Jan 3: Hardening, review, retro
- [ ] Full suite in `server/` and `client/`: lint, typecheck, test, build. Server tests also with `TZ=America/Los_Angeles npm test` (and `TZ=UTC`).
- [ ] `npm audit` shows 0 vulnerabilities in both folders. Secret scan: `git ls-files | grep -E "\.env"` shows only `.env.example` and `.env.test.example`. Confirm GitHub secret scanning is enabled.
- [ ] `create-admin` script (section 11, item B3): interactive prompt, password not echoed, never a command argument, `mustChangePassword = true`, refuses an existing email. Test it against the test database, never production.
- [ ] Manual walk-through as Admin and as Employee on a phone-width browser, including: refresh keeps the session, two tabs with different users, expired token.
- [ ] If time: CSP dry run (section 8, last item).
- [ ] Update `docs/versions.md`: fill the npm and git lines, move proven items from "Not proven yet" (section 13). Update `CLAUDE.md` if a rule changed.
- [ ] README: install, env, migrate, seed, run, test (short; the full README is Sprint 4).
- [ ] Update `docs/product-backlog.md` (mark done, note leftovers). Sprint review notes for the mentor.
- [ ] Retro: **record actual points finished (velocity)** and decide the Sprint 2 capacity rule. Submit Module 1 with margin before Jan 3 midnight.

---

## 5. Schema and raw SQL

The Prisma schema is the one in `CLAUDE.md` with the two extra indexes (Day 2). Raw SQL goes in the `--create-only` migration:

```sql
-- Only one open (not returned) checkout per asset
CREATE UNIQUE INDEX one_open_checkout_per_asset
  ON "Checkout" ("assetId") WHERE "returnedDate" IS NULL;

-- Serial number unique among non-deleted assets, case-insensitive
CREATE UNIQUE INDEX asset_serial_unique_active
  ON "Asset" (lower("serialNumber"))
  WHERE "isDeleted" = false AND "serialNumber" IS NOT NULL;

-- Category names unique, case-insensitive
CREATE UNIQUE INDEX category_name_lower_unique
  ON "Category" (lower("name"));

-- Price can never be negative, even if a service forgets to check
ALTER TABLE "Asset"
  ADD CONSTRAINT asset_price_nonnegative CHECK ("purchasePrice" >= 0);
```

Never `TRUNCATE`. Never edit a migration after it is committed (add a new one).

---

## 6. Environment schema (R15)

`parseEnv(raw)` rules (Zod 4, prints only the variable name and message, never the value):

| Variable | Rule |
|---|---|
| `NODE_ENV` | enum `development`, `test`, `production` |
| `PORT` | integer 1 to 65535 (read from the environment on hosts) |
| `CLIENT_URL` | valid URL and `new URL(v).origin === v` (no trailing slash, no path) |
| `DATABASE_URL` | valid URL, protocol `postgresql:` or `postgres:` |
| `JWT_SECRET` | at least 32 chars, must not contain `CHANGE_ME` |
| `JWT_EXPIRES_IN` | format such as `8h`, `30m`, `7d` |
| `BCRYPT_ROUNDS` | integer 4 to 15; below 10 only when `NODE_ENV=test` |

Test file loading: when `NODE_ENV=test`, load `.env.test` with `override: true`, so the dev `DATABASE_URL` is never used by mistake. If dotenv prints a banner, use its `quiet` option. Sprint 3 adds the email and overdue variables. `ADMIN_EMAIL` and `ADMIN_PASSWORD` do not exist (create-admin is interactive).

---

## 7. Server design rules

**Middleware order in `createApp()`** (M7): request id, request logger, helmet, CORS, `no-store` on `/api`, `express.json({ limit: "10kb" })`, routers, unknown `/api` route 404, error handler. The general `/api` rate limiter is added in Sprint 2 (Day 7). `app.disable("x-powered-by")`, `trust proxy` = 1.

**CORS (R10):** origin = `CLIENT_URL` only, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, allowed headers `Authorization` and `Content-Type`, no credentials, `maxAge` 600 (fewer preflights). `OPTIONS` never reaches `authenticate`.

**Error handler mapping:**

| Source | Result |
|---|---|
| Zod error in `validate` | 400 `VALIDATION_ERROR`, `details` = `[{ path, message }]` from `error.issues`, never the submitted values |
| Malformed JSON | 400 `INVALID_JSON` |
| Body over 10 kb | 413 `PAYLOAD_TOO_LARGE` |
| Missing body or non-JSON content type | 400 `VALIDATION_ERROR` (never a crash) |
| Prisma P2002 / P2025 / P2003 | 409 / 404 / 409 (services override P2002 with a specific message) |
| Prisma P2034 (serialization failure) | 409 "Please try again" |
| Connection and timeout errors (P1001, P1002, P1008, P1017, P2024, P2028, initialization errors; confirm in the Prisma error reference) | 503 `SERVICE_UNAVAILABLE`, generic message |
| `AppError` | its own status and code |
| Anything else | 500 `INTERNAL_ERROR`, generic message, includes `requestId` |

Never send stack traces, SQL or the connection host to a client.

**Logging (M15, R14):** `logger` writes one JSON line (`level`, `message`, ids, `requestId`). The request logger logs method, path **without the query string**, status, duration and user id (skip `/api/health`). Never log emails, bodies, tokens, passwords or whole error objects. Silent in tests.

**Process (M9):** `server.ts` logs (message only) and exits non-zero on `uncaughtException` and `unhandledRejection`. On `SIGTERM` and `SIGINT`: close the HTTP server, `prisma.$disconnect()`, force exit after 10 s.

**Services:** only services call Prisma. Asset and condition changes use conditional single-row updates (`updateMany` with the expected state in `where`, then `count === 1`), never read-then-write.

---

## 8. Client design rules

**Token module `lib/token.ts` (E3: `localStorage`, strict CSP):**
- The only file that touches `localStorage`, one key `assetbox.token`, functions `get`, `set`, `clear`. Reads are wrapped in try/catch; a missing or corrupt value means "no session".
- ESLint enforces it: `no-restricted-globals` and `no-restricted-properties` for `localStorage`, `sessionStorage` (including `window.` and `globalThis.` forms) everywhere except `lib/token.ts`; `no-restricted-syntax` forbidding the `dangerouslySetInnerHTML` JSX attribute. Prove the rules work with a deliberate violation before relying on them.
- The token is never put in a URL, never logged, never copied elsewhere (not in React Query, not in another storage).

**API client:** one Axios instance, `baseURL = VITE_API_URL`, timeout 30 s, relative request paths only (no call uses an absolute URL, so the token only goes to the configured API). The request interceptor adds the `Authorization` header. The response interceptor:
- 401 on any path except `/auth/login`: handled **once** even if several requests fail together (module-level guard): clear the token, clear the query cache, redirect to login with "Session expired, please log in again".
- 403 `PASSWORD_CHANGE_REQUIRED`: redirect to change-password.
- Timeouts, network errors and 503 are not session errors and never clear the token.

**Bootstrap (R7):** on load, `AuthProvider` reads the token. No token: anonymous. Token present: status `loading` (show a loading screen, never redirect yet) and call `GET /auth/me`. Success: authenticated (if `mustChangePassword`, go to change-password). **Only a 401 clears the token.** A timeout, network error or 503 shows "Server unavailable, retry" and keeps the token.

**Multi-tab (R6):** listen to the `storage` event on the token key for **any** change (removed or replaced): clear the query cache and re-bootstrap. This stops tab 1 from showing user A's data while sending user B's token.

**Return path:** after a 401 redirect, the login page returns to the original page only if `isSafeReturnPath(path)`: starts with a single `/`, never `//`, `/\`, or a scheme, not `/login`, length at most 200. Unit-tested. Hiding links by role is convenience only; the server is the authority.

**React Query defaults (O5):** no retry on 4xx, `staleTime` 30 s, `placeholderData: keepPreviousData` on lists. Every page has loading, empty and error states (error has a retry button). Forms disable the submit button while pending and show server field errors.

**Routing:** React Router 7 (import from `"react-router"`; confirm the `RouterProvider` import path). Protected routes wait for bootstrap to finish.

**CSP-ready code (strict CSP is mandatory in Sprint 4):** no inline `style={{...}}`, no inline scripts, no third-party scripts, fonts, CDNs or analytics, no `eval`. Optional Day 7 dry run: run `npm run build && npm run preview` with a `Content-Security-Policy-Report-Only` header from the Vite preview headers option (confirm the option name) using `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' http://localhost:4000; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, click through the app and record any console violation.

---

## 9. Test infrastructure (R1, R2, R9, H8)

- `utils/safety.ts` (pure functions, parse with `new URL`, never `includes`):
  - `assertSafeTestTarget(url)`: host is `localhost` or `127.0.0.1` **and** database name ends with `_test`.
  - `assertSafeSeedTarget(url, { allowRemote })`: host is `localhost` or `127.0.0.1`, unless `allowRemote`. The dev seed never allows remote.
- Vitest `globalSetup`: load `.env.test`, call `assertSafeTestTarget`, then run `npx --no-install prisma migrate deploy` with `DATABASE_URL` set to the test URL (on Windows use `shell: true` or `npx.cmd`). If the guard fails, nothing runs.
- `vitest.config.mts`: `fileParallelism: false` so test files never wipe each other's data, plus `globalSetup` and `setupFiles`. Confirm all option names in the Vitest 5 types.
- `tests/setup.ts` runs the guard again, exposes the `deleteMany` reset (FK order: Notification, ConditionLog, Checkout, Asset, Category, User) and disconnects Prisma after the run.
- Every test file builds a fresh app with `createApp()` in `beforeEach` (fresh limiters). Rate-limit tests live in their own file.
- Services take `now`; tests pass fixed dates. Bcrypt rounds 4 in tests.

---

## 10. Test list

**Safety and config**
1. `assertSafeTestTarget` and `assertSafeSeedTarget`: pass for localhost and 127.0.0.1; fail for a remote host, for `postgresql://u:localhost@evil.com/assetbox_test`, for `postgresql://u:test123@neon-host/assetbox_prod`, for a local database not ending in `_test` (test target), and for an invalid URL.
2. `parseEnv`: short `JWT_SECRET`, `CHANGE_ME` secret, `CLIENT_URL` with trailing slash or path, `PORT` "abc", `BCRYPT_ROUNDS` 3 or 16, rounds 8 outside test: all rejected. Error text contains no secret value.
3. Utils: dates (`2026-02-31` rejected, leap day, `todayPKT` and `endOfDayPKT` near midnight), `idParam` (0, 2147483648, `1e3`, blank, `-1`, `1.5`, array rejected), text helper (NUL, tab in a name, newline in notes, blank becomes null, over max), `normalizeEmail`, `escapeLike`, pagination bounds, `isSafeReturnPath` (client).

**HTTP hardening**
4. Preflight from `CLIENT_URL` gives 204 with the right headers; another origin gets no `Access-Control-Allow-Origin`. `OPTIONS` never gives 401.
5. Malformed JSON 400 `INVALID_JSON`; body over 10 kb 413; no body or wrong content type 400; unknown `/api` route JSON 404; every `/api` response has `Cache-Control: no-store`; no `X-Powered-By`; a forced 500 has no stack trace and contains `requestId`; a simulated P1001 gives 503; unknown query key and repeated query key give 400.

**Auth (US1)**
6. Valid login; wrong password; unknown email (identical body and status); inactive user (identical, and bcrypt still ran); email trimmed and case-insensitive; password over 72 bytes or empty gives the generic 401; extra body field 400; response never contains `passwordHash`.
7. Token checks: no header, `Bearer` alone, double space, wrong scheme, malformed token, expired, wrong secret, `alg:none`, `sub` non-numeric, missing, `0`, `99999999999`: all 401 and never 500.
8. Token issued before the password change (forge it with `iat` 60 s in the past) gives 401; the fresh token from change-password gives 200 (R5); deactivated user's token 401; demoted role loses admin access immediately; role comes from the DB, not the token.
9. `mustChangePassword`: blocked (403 `PASSWORD_CHANGE_REQUIRED`) everywhere except `GET /auth/me` and `PATCH /auth/change-password`; after changing it works.
10. Change-password: wrong current password gives 400 with a field error (not 401); new equal to current 400; new under 8 bytes or over 72 bytes or containing NUL 400; success returns a token and clears `mustChangePassword`; the limiter blocks the 11th failure with 429.
11. Login limiter: 10 failures then 429 `RATE_LIMITED`; **successful logins do not count** (12 successes in a row are fine); a different app instance has a fresh counter.
12. Route matrix: every route in the file gives 401 without a token, 403 for the wrong role, and 403 `PASSWORD_CHANGE_REQUIRED` for a user who must change the password (except the two allowed routes).

**Categories (US13)**
13. Employee reads the list (max 200 items), employee create, rename and delete give 403; admin CRUD works; name trimmed, 1 to 100 chars; duplicate with a different case 409 with a clear message; rename to its own name works; delete with assets 409 ("used by assets, including deleted ones"); delete of an unknown id 404.

**Assets (US2)**
14. Create: tag `AB-0001` format and sequence; initial `ConditionLog` written; `DAMAGED` without notes 400; `DAMAGED` with notes gives `UNDER_REPAIR`; unknown category 400; price `-1`, `1e3`, `1.234`, `100000000`, `"abc"` rejected; price `0`, `99999999.99` accepted and returned as a two-decimal string; future purchase date and `2026-02-31` rejected; blank optional fields saved as null; extra fields (`status`, `assetTag`, `condition` on PUT) 400.
15. Serial: duplicate in a different case 409 with a clear message; the same serial allowed after the first asset is soft-deleted; two concurrent creates with the same serial give one 201 and one 409.
16. Update: omitted fields unchanged; null or blank clears an optional field; empty body 400; deleted asset 404; duplicate serial on update 409.
17. Delete: sets `isDeleted`; asset with status `CHECKED_OUT` gives 409 (set directly in the test); already deleted or unknown 404; deleted assets disappear from the list and detail.
18. Detail: admin sees everything; employee sees only `id, name, assetTag, category, status, condition`; employee on a RETIRED or deleted asset 404; employee write 403.
19. Timezone: the asset tests pass under `TZ=UTC` and `TZ=America/Los_Angeles` (purchase date round trip, "not in the future" near PKT midnight).

**Search (US3)**
20. Each filter alone and combined; search matches name and tag, case-insensitive; admin search matches serial, employee search does not (and employee response has no serial); `%` and `_` act as plain text (if Prisma does not escape them, add `escapeLike`); whitespace-only search equals no search; search over 100 chars 400.
21. Pagination: `page` 0 or 10001 400, `pageSize` 51 400, default 10, stable order with duplicate names, `meta.total` correct, a page past the end returns an empty list; employee list excludes deleted and RETIRED assets even with `status=RETIRED`.

**Client (Vitest or manual, keep small)**
22. `isSafeReturnPath`, token module (corrupt value), bootstrap behaviors (401 clears the token; timeout keeps it), single 401 handling with parallel failures. If client test tooling is not set up, cover these in the manual walk-through and do not add packages.

---

## 11. Story criteria and extras (additions to the backlog)

- **TS1:** done in setup (commits `149d61d`, `8ad3fbd`); this sprint finishes the shared foundation. Versions are recorded in `docs/versions.md`.
- **US1 extras:** items 1 to 6 and the tests above. `create-admin` (B3) on Day 7: asks for email and password interactively (password not echoed; try a muted readline prompt, and if Git Bash will not cooperate tell me before changing the approach), validates with the same Zod rules, uses `normalizeEmail`, creates a user with `mustChangePassword = true`, never logs the password.
- **US13:** empty create body 400; categories list for employees is read-only; categories are never paginated but capped at 200.
- **US2:** decisions 7 to 10; the category pre-check gives 400, not a generic P2003.
- **US3:** list items are slim (admin: `id, assetTag, name, category, serialNumber, status, condition`; employee: the same without `serialNumber`).

---

## 12. Scope guard (apply in this order if behind)

1. Optional tasks.
2. Categories rename and delete UI (keep the list, create and the API).
3. US3 filter and pagination polish (keep working API pagination).
4. Items that may slip to Sprint 2 Day 1: multi-tab sync, `create-admin` wrapper, the `TZ` test run, request id logging, the CSP dry run.

**Never slip:** H1 (fresh token), H2 (failed-only limiter), H4 to H8 (condition owner, NUL-safe text, route structure, RETIRED scoping, serial test runs), M1 to M3 (login timing, price string, date handling), R1 to R5 (test and seed guards, test DB migration, 400 for wrong current password, strict `sub`, deterministic token tests), employee scoping, validation, soft-delete rules, auth tests.

**Optional tasks (only if ahead):** CI workflow (lint and test on PR), filters kept in the URL (Sprint 4 dashboard cards need it, so it can also be done in Sprint 4 Day 3).

---

## 13. Not proven yet (verify this sprint, then record in `docs/versions.md`)

- `prisma migrate dev` with the `effect` and `deepmerge-ts` overrides; partial indexes and the CHECK on PostgreSQL 19 with no drift.
- Vitest 5 option names: `globalSetup`, `fileParallelism`, `setupFiles`.
- express-rate-limit 8: `limit`, `skipSuccessfulRequests`, `skip`, `handler`, no key-generator warnings for the user-id key.
- helmet 9 defaults; cors option names (`maxAge`).
- `jsonwebtoken` accepting an explicit `iat` in the payload; bcrypt 6 behavior with NUL and over 72 bytes.
- Whether Prisma `contains` escapes `%` and `_`.
- `@hookform/resolvers` 7 with Zod 4; React Router 7 `RouterProvider` import path; Vite preview headers option; dotenv `quiet`.
- Prisma error codes for connection failures (P1001 etc.) in the Prisma 6 reference.

---

## 14. Security and performance checklist (Day 7)

- [ ] Every non-auth router is mounted with `authenticate` then `requirePasswordChanged`; the matrix test passes.
- [ ] Employee scoping lives inside `where`; no private field in employee responses (checked by tests 18 and 20).
- [ ] No `$queryRawUnsafe`; no raw SQL outside migrations (`git grep -nE "queryRawUnsafe|executeRawUnsafe"`).
- [ ] No `dangerouslySetInnerHTML`, no `localStorage` outside `lib/token.ts` (`git grep -n "localStorage" client/src`).
- [ ] No `console.log` in `server/src`; logs contain no emails, tokens or bodies.
- [ ] Secrets only in `.env` files that are untracked; secret scan clean; `npm audit` 0.
- [ ] Login time measured with 12 rounds and written in the log. Asset list uses slim `select`, `findMany` and `count` in parallel, and the planned indexes exist.
- [ ] Production bundle size noted from `npm run build`.

---

## 15. Definition of Done (each story)

- Acceptance criteria met, including edge cases and security notes, and demonstrated.
- Tests written and passing; lint, typecheck and build pass in `server/` and `client/`.
- `npm audit` shows 0 vulnerabilities (no exceptions). No `npm audit fix`, `--force` or `npm update`. No new packages without approval (`save-exact`).
- No secrets committed; no sensitive `console.log`.
- Validation on every input; admin and employee permissions checked.
- Loading, empty and error states exist in the UI; works at phone width.
- Docs updated if a rule changed.
- Merged through a pull request into `main`; board card moved to Done.

---

## 16. Risks and answers

| Risk | Plan |
|---|---|
| Prisma or DB setup eats Day 2 | Ask early; `migrate dev` is the proof of the overrides; checkpoint 1 |
| Auth tests take longer than expected | They are worth it; cut UI polish first |
| Day 6 too heavy (asset UI plus search) | API first; the Categories page and UI polish can slip |
| Parallel or leftover test data causes flaky tests | `fileParallelism: false`, fresh app per test, `deleteMany` reset |
| Mentor does not answer | Proceed with the defaults and note it in the log |

---

## 17. Daily log

| Day | Done | Blocked / learned | Plan for tomorrow |
|---|---|---|---|
| Mon Dec 28 | | | |
| Tue Dec 29 | | | |
| Wed Dec 30 | | | |
| Thu Dec 31 | | | |
| Fri Jan 1 | | | |
| Sat Jan 2 | | | |
| Sun Jan 3 | | | |

## 18. Retrospective (fill on Jan 3)

- Points completed: ___ / 20
- Went well:
- Slowed me down:
- Change for Sprint 2 (apply its capacity rule):
# CLAUDE.md — AssetBox

Instructions for Claude (and for me, the developer) when working in this repo.
Read this file first. Then read the sprint file for the current sprint (`docs/sprint-N.md`).

**Which file wins:**
- Stories and acceptance criteria → `docs/product-backlog.md`
- Day plans and sprint decisions → `docs/sprint-N.md`
- Package versions and syntax notes → `docs/versions.md`
- Conventions and rules → this file

If two files disagree, **stop and ask**. Do not pick one silently.

---

## 1. Project

**AssetBox** is a web app where an admin keeps an inventory of office equipment, records who borrowed what, due dates and return condition. Overdue items trigger an in-app notification and an email.

- Roles: `ADMIN`, `EMPLOYEE`.
- Responsive web app only (no desktop or native mobile).
- Business timezone: **PKT (UTC+5, no DST)**. All dates are stored in UTC.
- Solo 4-week internship project, Scrum adapted. The mentor is the Product Owner.
- Repo: `github.com/Mujee125/assetbox`, branch `main`, local path `/d/AssetBox/assetbox` (Windows, Git Bash).

| Sprint | Dates (2026–27) | Stories (points) |
|---|---|---|
| 1 | Dec 28 – Jan 3 | TS1 (4), US1 (6), US13 (2), US2 (5), US3 (3) = 20 |
| 2 | Jan 4 – 10 | US4 (3), US16 (2), US5 (8), US6 (5), US7 (3) = 21 |
| 3 | Jan 11 – 17 | US8 (3), US9 (5), US10 (8), US15 (3), US17 (2) = 21 |
| 4 | Jan 18 – 24 | US11 (5), US12 (3), US14 (3), TS2 (2), TS3 (5), TS4 (2) = 20 |

Out of scope: QR codes, photo upload, CSV export, audit log, PWA, Swagger, 1-day-before reminder, employee checkout requests, multi-location, barcode, SSO.

---

## 2. How Claude must work with me

I am a beginner (intern). Keep things simple.

- **One small step at a time.** Show one command, wait for my result, then continue.
- **Simple code and simple explanations.** No clever abstractions. Short functions, clear names, comments only where the reason is not obvious.
- **Complete files** when I ask for a file, not patches.
- **Versions come from `docs/versions.md` and my terminal output**, never from memory. Do not copy code from old blog posts without typechecking. Library options may differ in these versions.
- **Never** run `npm audit fix`, `npm update`, `--force`, or any upgrade during the 4 sprints.
- **Never** install a new package without my approval. Approved list: express, prisma, zod, jsonwebtoken, bcrypt, helmet, cors, express-rate-limit, dotenv, node-cron, nodemailer, `@hookform/resolvers`, eslint and typescript-eslint, and what is already in `package.json`. New packages are installed with `save-exact` (set in both `.npmrc`).
- **`npm audit` must show 0 vulnerabilities** (no exceptions, not even low) in `server/` and `client/` at the start and end of every sprint. If a new advisory appears, stop and tell me.
- **Never** paste, print, log or commit secrets (`DATABASE_URL`, `JWT_SECRET`, SMTP password, passwords). In the terminal use `read -rs VAR && export VAR`, then `unset VAR`.
- Prisma only through `npx --no-install prisma ...`. Never `prisma migrate reset`, `db push`, `TRUNCATE`, or a seed against a non-local database.
- Git: add files **by name** (`git add <file>`), never `git add .`. Never commit `.env` files. Docs-only commits may go straight to `main`.
- Do not add features outside the current story. If something is missing in the plan, ask.
- Always think about edge cases, security and performance for each change (see sections 6–10).

---

## 3. Tech stack

Exact versions: **`docs/versions.md`** (locked, from `npm ls`). Summary:

- **Server (CommonJS style, no `"type"` field):** Node 24 LTS, Express 5, TypeScript 5.9, Prisma 6 (classic `prisma-client-js`, no `prisma.config.ts`), PostgreSQL, Zod 4, jsonwebtoken (HS256), bcrypt (async), helmet, cors, express-rate-limit, node-cron, nodemailer, dotenv, Vitest + supertest, ESLint 10 (flat config), tsx.
- **Client (ES modules):** React 19, React Router 7 (import from `"react-router"`), TanStack Query 5, Axios (one instance), React Hook Form + `@hookform/resolvers` + Zod 4, Tailwind 4 (no config file), Vite 8, TypeScript 6.
- **Hosting (final choice Sprint 4 Day 1):** Netlify (frontend), Render (API), Neon (database).
- Why not Next.js (also the README line): "AssetBox is an authenticated internal dashboard with no SEO needs and a scheduled background job, so a React SPA with a dedicated Express API was chosen over Next.js."

**Syntax reminders**

| Topic | Use |
|---|---|
| Zod 4 | `z.strictObject({...})`, `z.email()` (trim and lowercase first), `error.issues` |
| Express 5 | `req.query` is read-only, so the validate middleware writes to `res.locals.validated`. Catch-all 404 is `app.use("/api", handler)`, not `app.get("*")` |
| TanStack Query 5 | object form `useQuery({ queryKey, queryFn })`, `isPending`, `placeholderData: keepPreviousData` |
| Vitest 5 | ESM only, so the config is `vitest.config.mts`, with `fileParallelism: false` |

---

## 4. Folder structure

File names may differ slightly. Keep the layers.

```
assetbox/
  CLAUDE.md
  README.md                       (Sprint 4)
  docs/
    product-backlog.md  sprint-1.md .. sprint-4.md  versions.md
    er-diagram.md                 (Mermaid, Sprint 1)
    security-review.md            (Sprint 4)
  server/
    .env.example  .npmrc  .nvmrc  vitest.config.mts  eslint.config.mjs
    prisma/  schema.prisma  migrations/  seed.ts
    scripts/ create-admin.ts  seed-demo.ts  seed-perf.ts  run-overdue.ts
    src/
      app.ts            createApp() factory (fresh limiters per app)
      server.ts         listen, scheduler, graceful shutdown
      config/           env.ts (parseEnv)
      lib/              prisma client
      middleware/       authenticate, requirePasswordChanged, requireRole,
                        validate, errorHandler, notFound, requestLogger, noStore
      routes/           auth, categories, assets, users, checkouts,
                        notifications, dashboard, health
      services/         business logic (routes stay thin)
      schemas/          Zod schemas
      email/            transport (lazy), templates, sendEmail
      jobs/             overdue check, scheduler
      utils/            dates, checkoutStatus, assetStatus, safety, logger,
                        normalizeEmail, text, password
    tests/
  client/
    .env.example  .npmrc  .nvmrc
    public/  _redirects  _headers  favicon
    src/
      lib/              token.ts (only place that touches localStorage),
                        api.ts (Axios), dates.ts, queryKeys.ts
      auth/  components/  pages/  hooks/  schemas/
```

Layers: **route** (parse and validate, call service, send response) → **service** (rules, transactions, Prisma) → **Prisma**. Routes never contain business rules. Services take `now` as a parameter so tests can fix time.

---

## 5. Commands

Server (`cd server`):

| Task | Command |
|---|---|
| Dev | `npm run dev` (tsx watch, `src/server.ts`) |
| Lint / typecheck / test | `npm run lint` / `npm run typecheck` / `npm test` |
| Build / start | `npm run build` / `npm start` |
| Migrate (local only) | `npx --no-install prisma migrate dev` |
| Migrate (hosts and test DB) | `npx --no-install prisma migrate deploy` |
| Dev seed | `npx --no-install prisma db seed` (`tsx prisma/seed.ts`) |
| Admin | `npm run create-admin` (interactive) |
| Demo data | `npm run seed:demo` (Sprint 4) |

Client (`cd client`): `npm run dev`, `npm run lint`, `npm run typecheck` (`tsc -b`), `npm run build`.

Fresh clone: `npm ci` in each folder (hosts: `npm ci --include=dev`). `psql` needs `export PATH="/d/PostgreSQL/assetbox/bin:$PATH"` in a new Git Bash window and always `-p 5434`. The `HMS-PostgreSQL` service on port 5432 belongs to another app: never touch it.

---

## 6. Environment variables

Server `.env` (never committed; `.env.example` lists names only):

| Variable | Notes |
|---|---|
| `NODE_ENV` | development / test / production |
| `PORT` | default 4000, read from env, no host passed to `listen` |
| `DATABASE_URL` | local: `postgresql://postgres:<password>@localhost:5434/assetbox` |
| `JWT_SECRET` | at least 32 characters (env schema enforces it) |
| `JWT_EXPIRES_IN` | `8h` |
| `BCRYPT_ROUNDS` | 12 (measured on the live host in Sprint 4, never below 10) |
| `CLIENT_URL` | the client's own origin, no trailing slash |
| `EMAIL_ENABLED` | default `false` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Mailtrap (EMAIL_FROM must be an email) |
| `OVERDUE_CRON` | default `0 9 * * *` |
| `OVERDUE_REPEAT_DAYS` | 1–30, default 3 |
| `RUN_OVERDUE_ON_STARTUP` | `true` in production |

`.env.test` (test DB `assetbox_test`) is loaded with `override: true`. There is no `ADMIN_EMAIL` or `ADMIN_PASSWORD`: the admin is created with the interactive `create-admin`. Client: `VITE_API_URL` (e.g. `http://localhost:4000/api`), baked in at build time.

`parseEnv(source)` validates everything with Zod at startup and exits on error. Business code never reads `process.env` directly (the overdue job reads no env; the scheduler passes options in).

---

## 7. API conventions

- Base path `/api`. **Envelope:** success `{ success: true, data, meta? }`, error `{ success: false, error: { code, message, details? } }`.
- **Error codes:**

| Code | HTTP |
|---|---|
| VALIDATION_ERROR, INVALID_JSON | 400 |
| UNAUTHORIZED | 401 |
| FORBIDDEN, PASSWORD_CHANGE_REQUIRED | 403 |
| NOT_FOUND | 404 |
| CONFLICT | 409 |
| PAYLOAD_TOO_LARGE | 413 |
| RATE_LIMITED | 429 |
| INTERNAL_ERROR | 500 |
| SERVICE_UNAVAILABLE | 503 |

- **Prisma mapping:** P2002 → 409, P2025 → 404, P2003 → 409, P2034 → 409, connection errors (P1001, P1002, P1008, P1017, P2024, P2028) → 503. Malformed JSON → 400, too large → 413, unknown `/api` route → JSON 404. A 500 never shows a stack trace or internals.
- **`Cache-Control: no-store`** on every `/api` response.
- **Middleware order:** (request id/logger) → helmet → cors → general limiter → `express.json` → routers → notFound → errorHandler. Preflight returns 204. `trust proxy` = 1. No body or wrong content type on a body route → 400.
- **CORS:** origin exactly `CLIENT_URL`, methods GET/POST/PUT/PATCH/DELETE/OPTIONS, headers Authorization and Content-Type, no credentials, `maxAge` 600.
- **Router rule:** `/auth` router uses only `authenticate` where needed (login is open). **Every other router uses `authenticate` → `requirePasswordChanged` → `requireRole`.** A route-matrix test checks every route for no token (401), wrong role (403) and `mustChangePassword` (403).
- **Validation:** Zod strict objects. Unknown or repeated query keys → 400. Id params are integers 1–2147483647 else 400.
- **Pagination:** `page` 1–10000, `pageSize` 1–50 (default 10), always a stable `orderBy` with `id` as a tiebreaker, `meta: { page, pageSize, total }`. A page past the end returns an empty list. Every list is paginated or capped (categories `take: 200`).
- **Shared helpers:** `normalizeEmail` (trim, lowercase, max 254); text helper (trim, max length, no control characters, tab/newline allowed only in notes, blank → null).
- **Logging:** one tiny `logger` util writing JSON lines (request id, method, path, status, duration). No emails, tokens, passwords or request bodies. ESLint `no-console` except in `scripts/`.
- **Process:** exit non-zero on `uncaughtException`/`unhandledRejection`. Graceful SIGTERM/SIGINT: stop cron, close server, `prisma.$disconnect()`, close the mail transport, force exit after 10 s.
- `/api/health` does not touch the database (a green health check does not prove the DB works).

**Endpoints**

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` |
| Categories (admin writes, all read) | `GET/POST /categories`, `PUT/DELETE /categories/:id` |
| Assets | `GET/POST /assets`, `GET/PUT/DELETE /assets/:id`, `PATCH /assets/:id/status`, `POST /assets/:id/condition`, `GET /assets/:id/condition-logs`, `GET /assets/:id/history` |
| Users (admin) | `GET/POST /users`, `GET/PUT /users/:id`, `PATCH /users/:id/deactivate`, `PATCH /users/:id/reactivate`, `POST /users/:id/reset-password`, `GET /users/:id/history` |
| Checkouts | `POST /checkouts`, `GET /checkouts?status=active\|overdue\|returned`, `PATCH /checkouts/:id/return`, `PATCH /checkouts/:id/extend` |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read` |
| Dashboard (admin) | `GET /dashboard/stats` |

---

## 8. Security rules

**Authentication**
- JWT HS256 only: `jwt.verify` pinned with `algorithms: ["HS256"]`. Strict `sub`. Header must be exactly `Bearer <token>`. `JWT_EXPIRES_IN=8h`. `iat` is in seconds.
- `authenticate` reloads the user on every request (selects only `id, role, isActive, mustChangePassword, passwordChangedAt`). Reject inactive users and tokens issued before `passwordChangedAt`. A database error → 503, not 401.
- Login: always run bcrypt (real hash, or the dummy hash when the user is unknown) before checking `isActive`. **One generic 401** for unknown email, wrong password and inactive user. Login password 1–72 bytes (else generic 401).
- Password rules when setting: 8–72 **bytes** (bcrypt limit), async bcrypt API only. Change-password: wrong current password → 400 on the field (counted by the limiter), new password equal to current → 400, success returns a **fresh token** (old tokens fail).
- `mustChangePassword` users can only call `/auth/*`.
- Temporary passwords (create user, reset, reactivate): server-generated, 16 characters with `crypto.randomInt`, no look-alike characters, shown once, response `no-store`, never logged.
- Admin reset sets `passwordChangedAt`. Deactivate sets `isActive=false` and `passwordChangedAt=now`. Admin cannot reset their own password via reset.

**Rate limits** (fresh instances per `createApp`, never count `OPTIONS`)
- Login: 10 failed attempts / 15 min / IP (`skipSuccessfulRequests`).
- Change-password and reset-password/reactivate: separate limiters of the same size (10 / 15 min).
- General `/api`: 1000 / 15 min / IP, skips `/api/health`, off in tests.
- Known limitation: per IP, so one attacker can lock out an office sharing an IP for 15 minutes.

**Authorization**
- Server enforces everything. Hiding a button is never security.
- Employees see only non-deleted, non-RETIRED assets (RETIRED = 404 for them), only their own checkouts (another `userId` → 403) and their own notifications (other users' → 404). Employees get a reduced asset field set (name, tag, category, status, condition). Admin also sees serial number, price, dates.
- Admin cannot change their own role, cannot demote or deactivate the last active admin (`Serializable` transaction, P2034 → 409). `PUT /users/:id` never touches passwords.

**Data safety**
- Prisma only. No `$queryRawUnsafe` / `$executeRawUnsafe`. Raw SQL only in migrations. Search escapes `%` and `_` (`escapeLike`).
- Conditional writes: `updateMany`/`deleteMany` with the expected state in `where` (for example `isDeleted: false`), then check the count.
- Services catch P2002 and return a clean 409.
- Price is a decimal **string** (`^\d{1,8}(\.\d{1,2})?$`) in and out. No `Number` math. DB CHECK `asset_price_nonnegative`.

**Test and seed safety** (in `utils/safety.ts`)
- `assertSafeTestTarget`: host is `localhost` or `127.0.0.1` **and** the database name ends with `_test`. Parse URLs with `new URL`.
- `assertSafeSeedTarget(url, { allowRemote })`: refuses a remote host without the flag.
- Before `create-admin` or `seed:demo` runs on a non-local database: print only the **hostname and database name**, require typing the hostname. `seed:demo` also needs `--remote-demo`.
- Perf data only in the separate `assetbox_perf` database. Never reset the dev DB.

---

## 9. Domain rules

**Time**
- Store UTC. Show PKT. Helpers in `server/src/utils/dates.ts`: `todayPKT(now)`, `startOfPktDay(now)`, `pktDayDiff(a, b)`, `parseDueDate`, `assertDueDateInRange`. Client: `lib/dates.ts` (instants with `Intl` `timeZone: "Asia/Karachi"`, date-only values with `timeZone: "UTC"`, `todayPkt()`, `addDaysPkt()`). **Never `toISOString()` to get "today".**
- `purchaseDate` is a date only: UTC midnight in, `YYYY-MM-DD` out, "not in the future" compared with `todayPKT`.
- Due date arrives as a date string; the **server** builds 23:59:59 PKT. It must be on or after today (PKT) and at most 365 whole PKT days after the checkout date.
- Tests run under `TZ=UTC` and `TZ=Asia/Karachi` (and `America/Los_Angeles`).

**Assets**
- Tag `AB-0001` format, generated in a transaction (temporary tag `TMP-<uuid>` then updated). Serial number unique case-insensitively among non-deleted assets (partial unique index). Category must exist (missing `categoryId` on create → 400).
- Soft delete (`isDeleted`). Delete is refused with 409 if the asset is `CHECKED_OUT`. Deleted assets are 404 for everyone.
- **Condition changes only through `POST /assets/:id/condition`** (and return). `PUT /assets/:id` rejects `condition` and `status`.
- On create: GOOD/FAIR → `AVAILABLE`; DAMAGED/NEEDS_REPAIR requires notes and gives `UNDER_REPAIR`. Create writes the first ConditionLog.
- Manual bad condition → status `UNDER_REPAIR` in the same statement. Condition update is refused on CHECKED_OUT, RETIRED and deleted assets.
- **Status table** (`PATCH /assets/:id/status`, rules in `canChangeStatus(asset, target)`):

| From → To | Allowed |
|---|---|
| AVAILABLE → UNDER_REPAIR, RETIRED | yes |
| UNDER_REPAIR → AVAILABLE | only if condition is GOOD or FAIR |
| UNDER_REPAIR → RETIRED | yes |
| RETIRED → UNDER_REPAIR | yes |
| RETIRED → AVAILABLE | **no** |
| CHECKED_OUT → anything | never manual (changes only by return) |
| any → same status | 409 |
| any → CHECKED_OUT | 400 |

  Invariant: an asset is never `AVAILABLE` with a bad condition.
- Categories: name 1–100, unique case-insensitive. Delete refused if any asset uses it ("used by assets (including deleted ones)").
- Search: max 100 chars, name + tag (admin also serial), whitespace-only = no search, `%` and `_` are literal.

**Users**
- Email unique (normalized). Deactivation is blocked (409) while the user has open checkouts. Explicit state errors: reset on an inactive user → 409 "reactivate first", reactivate on an active user → 409, deactivate on an inactive user → 409.
- **Reactivate = reset:** new temporary password, `mustChangePassword=true`, `passwordChangedAt=now`, returns `{ temporaryPassword }`.

**Checkouts**
- Admin only creates, returns and extends. Any active user (including an admin) may borrow.
- Check-out refuses assets that are not AVAILABLE or have bad condition. One open checkout per asset (partial unique index `one_open_checkout_per_asset`).
- **Check-out transaction:** touch the borrower (`updateMany isActive: true`), claim the asset (`updateMany` where `isDeleted: false`, `status AVAILABLE`, condition in GOOD/FAIR), create the Checkout (`checkoutDate = now`, `processedBy`) and a ConditionLog. P2002 → 409.
- **Return transaction:** `checkout.updateMany` where `returnedDate: null`, then asset `updateMany` where `status CHECKED_OUT` (count other than 1 → roll back, 409, `logger.error`), then ConditionLog. Return with DAMAGED/NEEDS_REPAIR requires notes (1–500) and the asset becomes `UNDER_REPAIR`; GOOD/FAIR → `AVAILABLE`.
- Lock order: user → asset → checkout (check-out), checkout → asset (return).
- **Extend (admin):** only open checkouts, new date later than the current one, within 365 days of the checkout date, resets `overdueNotifiedAt`. Optimistic write: `updateMany` where `returnedDate: null` and `dueDate` equals the value read. Count 0 → re-read: 404, or 409 "already returned", or 409 "checkout changed, please reload". Log admin id, checkout id, old and new date.
- **Derived status** (never stored), helpers in `utils/checkoutStatus.ts`: `active` = open and `dueDate >= now`; `overdue` = open and `dueDate < now` (strict); `returned`. Use `statusWhere(status, now)` and `deriveStatus(checkout, now)`. `overdueWhere(now)` wraps `statusWhere("overdue", now)` and is the **only** overdue definition.
- Ordering: active/overdue `dueDate asc, id asc`; returned `returnedDate desc, id desc`; no filter `checkoutDate desc, id desc`.
- `daysOverdue` (via `pktDayDiff`, minimum 1 when overdue) is in admin and employee responses.
- **Employee view keys (exact):** `id`, `asset {id, name, assetTag, category {name}}`, `checkoutDate`, `dueDate`, `returnedDate`, `status`, `daysOverdue`. Admin view adds `user {id, name}`, `processedBy {name}`, `notes`.
- History: `GET /assets/:id/history` and `/users/:id/history` = checkout history (fields `conditionAtCheckout`, `conditionAtReturn`, `returnNotes`). `GET /assets/:id/condition-logs` = condition history.

**Overdue job and notifications**
- `runOverdueCheck({ now?, sendEmail?: SendEmailFn | null, batchSize? })`: reads no env (batch default 100). The scheduler passes the real email function only when `EMAIL_ENABLED`.
- Repeat window by PKT days: `cutoff = startOfPktDay(now) - (OVERDUE_REPEAT_DAYS - 1) days`. A checkout is notified again only if `overdueNotifiedAt` is null or before the cutoff.
- Per overdue checkout: create an in-app `OVERDUE` notification and (if enabled) send an email; set `overdueNotifiedAt` only after email success or when email is disabled. Email failure never stops the job. Circuit breaker after 5 failures; at most 200 emails per run.
- Admin summary: once per admin per PKT day (`OVERDUE_SUMMARY`), max 50 rows, no emails inside; it is the first email dropped when the cap or breaker is hit.
- Email: subject `AssetBox: equipment overdue (<assetTag>)`, link exactly `${CLIENT_URL}/notifications`, recipients from the DB only, SMTP `secure` only on port 465 else `requireTLS: true`, lazy transport closed on shutdown. At-least-once delivery.
- Notification text: `Equipment overdue: <assetName> (<assetTag>) was due on <date PKT>.`
- One instance only (`isRunning` guard). `RUN_OVERDUE_ON_STARTUP=true` in production (free hosts sleep).
- Notifications: users read only their own (others 404). No mark-all-read, no cleanup. Bell uses `GET /notifications?unread=true&pageSize=1` and `meta.unreadCount`. Clicking a notification marks it read and does not navigate.

---

## 10. Data model (Prisma 6)

Enums: `Role {ADMIN, EMPLOYEE}`, `AssetStatus {AVAILABLE, CHECKED_OUT, UNDER_REPAIR, RETIRED}`, `AssetCondition {GOOD, FAIR, DAMAGED, NEEDS_REPAIR}`, `NotificationType {OVERDUE, OVERDUE_SUMMARY, SYSTEM}`.

Models: `User` (mustChangePassword, passwordChangedAt, isActive; relations named `Borrower` and `Processor`), `Category`, `Asset` (`purchaseDate DateTime? @db.Date`, `purchasePrice Decimal(10,2)`, `isDeleted`), `Checkout` (dueDate, returnedDate, `overdueNotifiedAt`), `ConditionLog`, `Notification` (`checkoutId` has no relation).

Indexes in the first migration: Asset `[categoryId]`, `[isDeleted, status]`; Checkout `[assetId]`, `[userId]`, `[returnedDate, dueDate]`; ConditionLog `[assetId, createdAt]`; Notification `[userId, isRead, createdAt]`.

Raw SQL in the migration (Prisma cannot express these):
- `one_open_checkout_per_asset`: unique on `"assetId"` where `"returnedDate" IS NULL`
- `asset_serial_unique_active`: unique on `lower("serialNumber")` where `"isDeleted" = false AND "serialNumber" IS NOT NULL`
- `category_name_lower_unique`: unique on `lower("name")`
- `asset_price_nonnegative`: `CHECK ("purchasePrice" >= 0)`

The ER diagram is `docs/er-diagram.md` (Mermaid). Prisma Studio is not an ER tool. Performance: slim `select`, `findMany` + `count` in `Promise.all`, no N+1.

---

## 11. Client rules

- **Token:** only `client/src/lib/token.ts` touches `localStorage` (key `assetbox.token`; `get`, `set`, `clear`; reads in try/catch). ESLint enforces it (`no-restricted-globals` / `no-restricted-properties` for `localStorage` and `sessionStorage`, including `window.` and `globalThis.` forms) and bans `dangerouslySetInnerHTML`. The token never goes in a URL, log, React Query cache or another storage.
- **Session bootstrap:** on load read the token and call `GET /auth/me` with a loading screen (never redirect while pending). Only a 401 from `/auth/me` clears the token. Timeout, network error or 503 keep it. `mustChangePassword` → change-password page.
- **Multi-tab:** the `storage` event is required. Logging out in one tab clears the query cache and logs out the others.
- **Axios:** one instance, `baseURL = VITE_API_URL`, relative paths only, timeout 30 s, one failure handler (timeout/network/503 → "The server may be waking up. Please try again in a moment." with retry; 429 → "Too many requests, wait a few minutes."; `PASSWORD_CHANGE_REQUIRED` → redirect; 401 not on `/auth/login` → clear session, "Session expired, please log in again."). `queryClient.clear()` on logout and 401.
- **React Query:** no retry on 4xx, `staleTime` 30 s, `keepPreviousData` for paged lists, search debounce 300 ms. One query-key file; the dashboard key is invalidated after every action that changes counts.
- **Safe redirects:** `isSafeReturnPath` accepts one leading `/`, never `//`, `/\`, a scheme, `/login`, over 200 chars. No links are built from user data.
- **CSP (production host, mandatory):** `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://YOUR-API.onrender.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. So: no inline `style` attributes or `style={{}}`, no `unsafe-inline` or `unsafe-eval`, no third-party scripts, fonts, CDNs or analytics. Report-Only first, then enforce.
- **Vite:** `build.assetsDir: "static"`. `_redirects`: `/* /index.html 200`.
- **UI:** every page has loading, empty and error states. Forms have labels, correct `type` and `autocomplete`. Destructive actions ask for confirmation. Responsive at 360, 768 and 1280 px. One date format via `lib/dates.ts`. Admin pages are hidden from employees and guarded; a user opening a forbidden page lands on `/dashboard` (admin) or `/my-checkouts` (employee). Landing: admin → dashboard, employee → my checkouts. Temporary passwords appear in a one-time dialog (plain text, `mutation.reset()` at once, "I have copied it").

---

## 12. Testing rules

- Vitest + supertest. `fileParallelism: false`. Tests use only `assetbox_test`: `globalSetup` runs `assertSafeTestTarget`, then `npx --no-install prisma migrate deploy` on the test URL. Clean tables with `deleteMany` in foreign-key order (no `TRUNCATE`).
- `createApp()` gives fresh limiters per test app. Services take `now`, so tests pass a fixed time. Token tests are deterministic.
- Every story needs tests for: the happy path, validation errors, 401/403/404, and its security criteria. Authorization tests are mandatory.
- **Race tests** (real concurrent requests): check-out twice, return twice, last-admin (two admins demote or deactivate each other), deactivate vs check-out (10 rounds, 200/409 only, never 500), status/condition invariant, two extends, extend vs return.
- Route-matrix test for every route. Exact-key test for employee responses. `%`/`_` search test. `TZ` runs in Sprint 1 Day 7 and Sprint 4.
- Done means green locally in both folders: lint, typecheck, test (server), build.

---

## 13. Definition of Done and scope

**Every story is done when**
1. Acceptance criteria in `docs/product-backlog.md` are met.
2. Tests are written and pass; lint, typecheck and build pass in both folders.
3. `npm audit` = 0 in both folders; no new packages without approval.
4. Security checks of the story are covered (auth, authorization, validation, safe errors).
5. Loading, empty and error states exist in the UI.
6. Docs updated if behavior changed. Committed with a clear message; `main` stays green.

**Descope order if behind:** US12 polish → US17 → US14 UI (keep API scoping) → US11 reduced (counts only) → US7 UI → US15 UI. Slip lists are in each sprint file.
**Never drop:** US1, US2, US5, US6, US8, US9, US10, and every security criterion (authorization, limiter, CSP, token rules, `npm audit` = 0, race tests for check-out and return).
**Capacity rule:** Sprint N+1 is planned from Sprint N velocity (≥ 18 as written, 14–17 reduced as the sprint file says, below 14 tell the mentor).

---

## 14. Mentor defaults (accepted)

1. Admin hands out equipment (no employee requests).
2. Mailtrap for email; `EMAIL_ENABLED=false` by default.
3. Deactivating a user with open checkouts is blocked (409).
4. Due date = 23:59:59 PKT.
5. Overdue notification repeats every 3 days (`OVERDUE_REPEAT_DAYS=3`).
6. Extending is allowed, at most 365 days from the checkout date.
7. Approved packages: see section 2.
8. No extra asset fields.

---

## 15. Known limitations (accepted, also in the README)

1. The JWT is in `localStorage`; any script on the page can read it (hence the strict CSP).
2. Logout is client-side only; a stolen token works until it expires or the password changes.
3. The login limiter is per IP.
4. One server instance only (the overdue job).
5. Email delivery is at-least-once.
6. Free-tier hosts sleep; the overdue job does not run during sleep.
7. After "extend due date" the original due date is not kept.
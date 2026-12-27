# AssetBox — Product Backlog

**Product Owner:** Mentor. **Developer:** Mujahid (solo, Scrum adapted, 8 h/day).
**Business timezone:** PKT (UTC+5, no DST). All dates are stored in UTC.
**Roles:** `ADMIN`, `EMPLOYEE`. Responsive web app only.

**Product:** an admin keeps an inventory of office equipment and records who borrowed what, due dates and return condition. Overdue items trigger an in-app notification and an email.

**Which file wins:** stories and acceptance criteria → this file. Day plans and sprint decisions → `docs/sprint-N.md`. Versions → `docs/versions.md`. Conventions → `CLAUDE.md`. If two files disagree, stop and ask.

---

## 1. Sprint plan (82 points)

| Sprint | Dates | Stories | Points |
|---|---|---|---|
| 1 | Dec 28 – Jan 3 | TS1 (4), US1 (6), US13 (2), US2 (5), US3 (3) | 20 |
| 2 | Jan 4 – 10 | US4 (3), US16 (2), US5 (8), US6 (5), US7 (3) | 21 |
| 3 | Jan 11 – 17 | US8 (3), US9 (5), US10 (8), US15 (3), US17 (2) | 21 |
| 4 | Jan 18 – 24 | US11 (5), US12 (3), US14 (3), TS2 (2), TS3 (5), TS4 (2) | 20 |

Module deadlines: Jan 3, Jan 10, Jan 17, Jan 24, 2027.

**Descope order if behind:** US12 polish → US17 → US14 UI (keep API scoping) → US11 reduced (counts only) → US7 UI → US15 UI.
**Never dropped:** US1, US2, US5, US6, US8, US9, US10, and every security criterion (authorization, limiter, enforced CSP, token rules, `npm audit` = 0, race tests for check-out and return).
**Capacity rule:** Sprint N+1 is planned from Sprint N velocity (≥ 18 as written, 14–17 reduced as the sprint file says, below 14 tell the mentor).

**Out of scope:** QR codes, photo upload, CSV export, audit log, PWA, Swagger, 1-day-before reminder, employee checkout requests, multi-location, barcode, SSO.

---

## 2. Mentor defaults (accepted, were "Open questions")

1. Admin hands out equipment. No employee requests (they would add about 8 points and push out US17 and US12).
2. Email uses Mailtrap. `EMAIL_ENABLED=false` by default.
3. Deactivating a user who has open checkouts is blocked (409).
4. Due date is 23:59:59 PKT.
5. Overdue notification repeats every 3 days (`OVERDUE_REPEAT_DAYS=3`).
6. Extending a due date is allowed, at most 365 days from the checkout date.
7. Approved packages: helmet, cors, express-rate-limit, `@hookform/resolvers`, eslint, typescript-eslint (plus everything already in `package.json`).
8. No extra asset fields.
9. Hosting: Netlify (frontend), Render (API), Neon (database). Final choice on Sprint 4 Day 1.

---

## 3. Definition of Done (every story)

1. All acceptance criteria below are met.
2. Tests are written and pass. Lint, typecheck and build pass in both folders.
3. `npm audit` = 0 vulnerabilities in `server/` and `client/`. No new packages without approval.
4. Security checks of the story are covered: authentication, authorization, validation, safe errors.
5. Every UI has loading, empty and error states.
6. Docs updated if behavior changed. Clear commit message. `main` stays green.

## 4. Rules that apply to every story

- Envelope `{success, data, meta}` and `{success:false, error:{code,message,details}}`. Error codes and the Prisma mapping are in `CLAUDE.md` section 7.
- Every `/api` response has `Cache-Control: no-store`.
- Every list is paginated (`page` 1–10000, `pageSize` 1–50, default 10) with a stable `orderBy` ending in `id`. Unknown or repeated query keys → 400. A page past the end returns an empty list.
- Id params are integers 1–2147483647, otherwise 400.
- Every router except `/auth` uses `authenticate` → `requirePasswordChanged` → `requireRole`.
- Request bodies are Zod strict objects. Text fields use the shared text helper (trim, max length, no control characters, blank → null).
- Services take `now` as a parameter.
- Dates: store UTC, show PKT. Never `toISOString()` for "today".
- No inline `style` in the client (CSP).

---

# SPRINT 1

## TS1 — Project setup and security baseline (4 pts)

**Status:** setup part done (commits `149d61d`, `8ad3fbd`). The code part is built in Sprint 1 Days 1–2.

**Done already**
- [x] Server and client skeletons, lint, typecheck, build and test pass.
- [x] Exact versions locked (`save-exact`, `.npmrc`, `.nvmrc`), recorded in `docs/versions.md`.
- [x] `npm audit` = 0 in both folders (overrides for `effect` and `deepmerge-ts` documented).

**Acceptance criteria (Sprint 1)**
- `.gitignore` is first and covers `.env*` (except `.env.example`), `node_modules`, `dist`. Secret scan `git ls-files | grep -E "\.env"` shows only `.env.example` files.
- `parseEnv(source)` validates all variables with Zod at startup and exits on error: `JWT_SECRET` ≥ 32 chars, `CLIENT_URL` is an origin without trailing slash, `EMAIL_FROM` is an email, numeric ranges for ports and `OVERDUE_REPEAT_DAYS` (1–30). Business code never reads `process.env`.
- `createApp()` factory with fresh limiters per app. Middleware order: request id/logger → helmet → cors → general limiter → `express.json` (size limit) → routers → notFound → errorHandler. `trust proxy` = 1, no `X-Powered-By`.
- CORS: origin exactly `CLIENT_URL`, methods GET/POST/PUT/PATCH/DELETE/OPTIONS, headers Authorization and Content-Type, no credentials, `maxAge` 600, preflight 204.
- Error handler mappings: P2002 → 409, P2025 → 404, P2003 → 409, P2034 → 409, connection errors (P1001, P1002, P1008, P1017, P2024, P2028) → 503 `SERVICE_UNAVAILABLE`, malformed JSON → 400 `INVALID_JSON`, too large → 413, unknown `/api` route → JSON 404, anything else → 500 with no internals.
- `validate` middleware (body, query, params). Query results go to `res.locals.validated` (Express 5 `req.query` is read-only). No body or wrong content type on a body route → 400.
- `utils/dates.ts` with `todayPKT`, `startOfPktDay`, `pktDayDiff`, `parseDueDate`, `assertDueDateInRange` (whole PKT calendar days).
- `utils/safety.ts`: `assertSafeTestTarget` (host `localhost`/`127.0.0.1` **and** database name ends `_test`, parsed with `new URL`) and `assertSafeSeedTarget(url, { allowRemote })`.
- `utils/logger.ts` (JSON line, no emails or bodies). ESLint `no-console` except in `scripts/`.
- `GET /api/health` works without touching the database.
- Process safety: non-zero exit on `uncaughtException`/`unhandledRejection`, graceful SIGTERM/SIGINT.
- `.env.example` lists names only (no `ADMIN_EMAIL`/`ADMIN_PASSWORD`); `DATABASE_URL` example uses port 5434.
- Vitest `globalSetup` runs the guard, then `npx --no-install prisma migrate deploy` on the test database. `.env.test` loaded with `override: true`. `fileParallelism: false`.
- Prisma schema and first migration with all models, enums, the indexes and the raw-SQL constraints listed in `CLAUDE.md` section 10. `docs/er-diagram.md` (Mermaid).
- Dev seed (`prisma.seed` = `tsx prisma/seed.ts`): dev accounts with `mustChangePassword=false`, a few categories.
- Tests: health, error handler mappings, validate middleware, env schema, safety guards, dates helpers.

---

## US1 — Login (6 pts)

*As a user I log in with email and password so I can use the system according to my role.*

**API**
- `POST /auth/login` (strict body: `email`, `password`). Email goes through `normalizeEmail`.
- Success: 200 with `{ token, user: { id, name, email, role, mustChangePassword } }`.
- **Generic 401** for unknown email, wrong password and inactive user (same message, same shape).
- bcrypt always runs: the real hash, or a dummy hash when the user is unknown, before the `isActive` check.
- Login password length is 1–72 **bytes**; outside that range → generic 401. The 8–72 rule applies only when setting a password.
- Login limiter: 10 failed attempts / 15 min / IP (`skipSuccessfulRequests`), never counts `OPTIONS`. Exceeded → 429 `RATE_LIMITED`.
- `GET /auth/me` returns the current user (same fields as above).
- `POST /auth/change-password` (strict body: `currentPassword`, `newPassword`). Wrong current password → 400 error on `currentPassword` (counted by a separate limiter, 10 / 15 min). New password equal to current → 400 on `newPassword`. New password 8–72 bytes. Success sets `mustChangePassword=false`, sets `passwordChangedAt` and returns a **fresh token**. The old token then fails with 401.
- Middleware: `authenticate` (header exactly `Bearer <token>`, `jwt.verify` pinned to `algorithms: ["HS256"]`, strict `sub`, reloads the user selecting only `id, role, isActive, mustChangePassword, passwordChangedAt`, rejects inactive users and tokens issued before `passwordChangedAt`, database error → 503 not 401), `requirePasswordChanged` (`mustChangePassword` users only reach `/auth/*`, others get 403 `PASSWORD_CHANGE_REQUIRED`), `requireRole`.
- JWT: HS256, `JWT_EXPIRES_IN=8h`, `iat` in seconds.
- bcrypt async API only, rounds from `BCRYPT_ROUNDS`.
- `npm run create-admin` is interactive (prompts for name, email, password with hidden input, `mustChangePassword=false`). Refuses a duplicate email. On a non-local database it prints only the hostname and database name and requires typing the hostname. (Built on Sprint 1 Day 7.)

**UI**
- Login page with labels, `autocomplete` (`username`, `current-password`), field errors, generic error message, 429 message, disabled button while submitting.
- Session bootstrap: read the token, call `/auth/me` behind a loading screen (never redirect while pending). Only a 401 from `/auth/me` clears the token; timeout, network error or 503 keep it. `mustChangePassword` → change-password page.
- Token only through `client/src/lib/token.ts` (key `assetbox.token`). ESLint forbids `localStorage`/`sessionStorage` elsewhere and `dangerouslySetInnerHTML`; proven with a deliberate violation.
- One Axios instance (`baseURL = VITE_API_URL`, relative paths only, 30 s timeout), Authorization header attached from the token module. A 401 on any path except `/auth/login` clears the session.
- Multi-tab: the `storage` event clears the query cache and re-bootstraps, so logging out in one tab logs out the others.
- Protected routes and `isSafeReturnPath` (one leading `/`, never `//`, `/\`, scheme, `/login`, ≤ 200 chars). Logout clears the token and the query cache.

**Tests**
- Login: success, wrong password, unknown email, inactive user (identical responses), byte-length limits, limiter (11th failed attempt → 429, successful logins not counted).
- Token tests (deterministic, fixed time): valid, expired, bad signature, wrong algorithm (`none`, HS512), missing or non-numeric `sub`, token before `passwordChangedAt`, inactive user, malformed header, wrong scheme, DB error → 503.
- Change-password: wrong current, same password, success returns fresh token and old token fails, limiter.
- Role and `mustChangePassword` middleware.
- Client: `isSafeReturnPath` table test.

---

## US13 — Manage categories (2 pts)

*As an admin I manage equipment categories so assets can be grouped.*

**API** (read: any signed-in user; write: admin)
- `GET /categories` returns all categories ordered by name, capped (`take: 200`). Includes `assetCount` for admin only.
- `POST /categories`, `PUT /categories/:id` with strict body `{ name }`: trimmed, 1–100 characters, unique **case-insensitively** (`category_name_lower_unique`). Duplicate → 409. Services catch P2002.
- `DELETE /categories/:id` refused with 409 if any asset uses it, with the message "used by assets (including deleted ones)".
- Unknown id → 404.

**UI**
- Admin page: list, create, rename, delete with confirmation; loading/empty/error states; employees do not see the page (the category list is only used in filters).

**Tests:** CRUD, duplicate differing only by case, delete with assets (including a soft-deleted asset), employee write → 403, no token → 401, name length and blank.

---

## US2 — Asset CRUD (5 pts)

*As an admin I add, edit and remove assets so the inventory is accurate.*

**Fields:** name, assetTag (generated), serialNumber (optional), category, purchaseDate (optional), purchasePrice (optional), status, condition. No other fields (Mentor default 8).

**API**
- `POST /assets` (admin): strict body. `categoryId` required (missing → 400, unknown category → 400 on the field). Tag `AB-0001` format generated in the same transaction (temporary `TMP-<uuid>`, then updated from the id).
- `purchasePrice`: decimal **string** `^\d{1,8}(\.\d{1,2})?$` in and out, no `Number` math, DB CHECK `asset_price_nonnegative`.
- `purchaseDate`: `YYYY-MM-DD`, stored at UTC midnight, returned as `YYYY-MM-DD`, not in the future (compared with `todayPKT`).
- `serialNumber`: unique case-insensitively among non-deleted assets (`asset_serial_unique_active`); duplicate → 409 (service catches P2002). Blank → null.
- Initial condition: GOOD or FAIR → status `AVAILABLE`. DAMAGED or NEEDS_REPAIR requires notes (1–500) and gives `UNDER_REPAIR`. Create writes the first ConditionLog.
- `GET /assets/:id`: admin sees all fields. **Employee** sees only name, tag, category, status, condition, and gets 404 for deleted and RETIRED assets.
- `PUT /assets/:id` (admin): updates name, serial, category, purchase date and price. **Rejects `status` and `condition`** (400). The write is conditional on `isDeleted: false` (`updateMany`, count 0 → 404).
- `DELETE /assets/:id` (admin): soft delete (`isDeleted = true`), conditional on `isDeleted: false` and not `CHECKED_OUT`. A `CHECKED_OUT` asset → 409. Deleted assets are 404 for everyone.

**UI** (admin): create form and edit form with validation, price and date inputs, category select, detail page, delete with confirmation. Employee: read-only detail with the reduced field set.

**Tests:** create (tag format, ConditionLog written, bad condition needs notes), serial duplicate differing by case, price and date edge cases (`0`, `99999999.99`, `100000000`, `1.234`, `-1`, future date), `PUT` rejects status/condition, delete rules, employee field set (exact keys), employee 404 for RETIRED and deleted, route-matrix entries.

---

## US3 — Search, filter, paginate assets (3 pts)

*As a user I find assets quickly.*

**API:** `GET /assets` with `q`, `status`, `categoryId`, `condition`, `page`, `pageSize`.
- `q`: trimmed, max 100 characters. Searches name and tag; **admin also searches serial number**. `%` and `_` are literal (`escapeLike`). Whitespace-only = no search.
- Admin sees non-deleted assets of any status. **Employee scoping happens inside the query**: non-deleted and not RETIRED (an employee filtering `status=RETIRED` gets an empty list). Employee items carry only the reduced field set.
- Unknown or repeated query keys → 400. Invalid enum values → 400.
- Stable order (`name asc, id asc`), slim `select`, `findMany` + `count` in `Promise.all`, `meta: { page, pageSize, total }`.

**UI:** search box (300 ms debounce), status, category and condition filters, pagination, `keepPreviousData`, loading/empty/error states. (URL-kept filters are added in Sprint 4 US12.)

**Tests:** each filter, combined filters, `%`/`_` search, whitespace search, page past the end, bounds (`page=0`, `pageSize=51`), employee scoping, admin serial search versus employee, repeated key → 400.

---

# SPRINT 2

## US4 — Manage employees (3 pts)

*As an admin I create and manage user accounts.*

**API** (admin only)
- `GET /users` (search by name or email, filter by role and active state, paginated, no password data ever). `GET /users/:id`.
- `POST /users` (strict body: name, email, role). Email via `normalizeEmail` (max 254), unique → 409. The server generates a temporary password (16 chars, `crypto.randomInt`, no look-alike characters), sets `mustChangePassword=true` and returns `{ user, temporaryPassword }` once, with `no-store`. The password is never logged.
- `PUT /users/:id` (name, email, role). **Never touches passwords.** An admin cannot change their own role. Demoting the last active admin → 409.
- `PATCH /users/:id/deactivate`: sets `isActive=false` and `passwordChangedAt=now`. Refused with 409 if the user has open checkouts, if it is the last active admin, or if the user is already inactive. An admin can deactivate another admin but not the last one. The last-admin checks run in a `Serializable` transaction; P2034 → 409.
- `PATCH /users/:id/reactivate`: only for inactive users (active → 409). Behaves like a reset (see US16).

**UI:** users list with search, create dialog, edit, deactivate/reactivate with confirmation, one-time password dialog (plain text, `mutation.reset()` at once, "I have copied it"). Admin pages are hidden from employees and route-guarded.

**Tests:** CRUD, duplicate email (case and spaces), last-admin protection, race: two admins deactivate or demote each other at the same time (exactly one succeeds), deactivate with open checkout, no password fields in any response, employee 403.

---

## US16 — Change and reset passwords (2 pts)

*As a user I change my password. As an admin I reset a forgotten one.*

- Change password (API from US1): forced page when `mustChangePassword`, and a voluntary change page for everyone. Success replaces the stored token with the fresh one (via the token module). New password 8–72 bytes, must differ from the current one.
- `POST /users/:id/reset-password` (admin): generates a temporary password, sets `mustChangePassword=true` and `passwordChangedAt=now`, returns `{ temporaryPassword }` once with `no-store`. An admin cannot reset their own password this way (400). An inactive user → 409 "reactivate first". Reset and reactivate share a limiter (10 / 15 min).
- `PATCH /users/:id/reactivate` does the same as reset and also sets `isActive=true`.
- After a reset, the user's old tokens fail (401) because of `passwordChangedAt`.

**Tests:** reset then old token 401, new temporary password works and forces a change, self-reset 400, inactive → 409, limiter, employee 403, password never in logs.

---

## US5 — Check out equipment (8 pts)

*As an admin I record that an employee borrows an asset.*

**API:** `POST /checkouts` (admin). Strict body: `assetId`, `userId`, `dueDate` (`YYYY-MM-DD`), `notes` (optional, 1–500).
- Server builds the due date as **23:59:59 PKT** (stored as UTC). It must be on or after today (PKT) and at most 365 whole PKT days after the checkout date.
- Any active user may borrow, including an admin. Unknown asset or user → 404. Inactive user → 409.
- The asset must be non-deleted, `AVAILABLE`, with condition GOOD or FAIR. `DAMAGED` and `NEEDS_REPAIR` assets are refused (409).
- **One transaction:** touch the borrower (`updateMany` where `isActive: true`), claim the asset (`updateMany` where `isDeleted: false`, `status: AVAILABLE`, condition in GOOD/FAIR → `CHECKED_OUT`), create the Checkout (`checkoutDate = now`, `processedBy`), write a ConditionLog (`conditionAtCheckout`). Count 0 at any step → 409. P2002 on `one_open_checkout_per_asset` → 409. Lock order user → asset → checkout.
- Response 201, admin view.
- `GET /checkouts?status=active|overdue|returned` (paginated). Admin: all, optional `userId`, `assetId`. Employee: **own only**; passing another `userId` → 403.
- **Derived status** (never stored): `active` = open and `dueDate >= now`; `overdue` = open and `dueDate < now` (strict); `returned`. Helpers `statusWhere(status, now)` and `deriveStatus(checkout, now)` in `utils/checkoutStatus.ts`.
- Ordering: active/overdue `dueDate asc, id asc`; returned `returnedDate desc, id desc`; no filter `checkoutDate desc, id desc`.
- Employee response keys (exact): `id`, `asset {id, name, assetTag, category {name}}`, `checkoutDate`, `dueDate`, `returnedDate`, `status`, `daysOverdue`. Admin adds `user {id, name}`, `processedBy {name}`, `notes`.

**UI:** check-out dialog from the asset page (employee picker searching active users, date picker with min/max, notes), clear conflict messages, list of checkouts with status tabs for admin.

**Tests:** happy path, each refusal (not available, bad condition, deleted, inactive user, past date, date > 365 days, unknown ids), TZ edge (due today in PKT around midnight), derived status boundaries (`dueDate == now` is active), **race: two simultaneous check-outs of one asset → exactly one 201 and one 409**, race: deactivate vs check-out (10 rounds, 200/409 only, never 500), exact-key test for employee view, employee scoping and 403.

---

## US6 — Return equipment (5 pts)

*As an admin I record the return and the condition of the equipment.*

**API:** `PATCH /checkouts/:id/return` (admin). Strict body: `condition` (required), `notes`.
- DAMAGED or NEEDS_REPAIR requires notes (1–500). The asset becomes `UNDER_REPAIR`. GOOD or FAIR → `AVAILABLE`.
- **One transaction:** `checkout.updateMany` where `returnedDate: null` (count 0 → 404 or 409 "already returned"), then asset `updateMany` where `status: CHECKED_OUT` (count other than 1 → roll back, 409, `logger.error`), then a ConditionLog (`conditionAtReturn`, notes). Lock order checkout → asset. Invariant: never `AVAILABLE` with a bad condition.
- Returning a checkout of an asset that was soft-deleted is not possible (delete is blocked while checked out).

**UI:** return dialog (condition select, notes required for bad conditions), overdue rows highlighted, success message shows the asset's new status.

**Tests:** each condition outcome, notes required, already returned → 409, unknown id → 404, **race: two simultaneous returns → one 200, one 409**, invariant test, employee 403.

---

## US7 — Checkout history (3 pts)

*As an admin I see who borrowed an asset and what an employee has borrowed.*

**API** (admin only, paginated, `checkoutDate desc, id desc`)
- `GET /assets/:id/history` and `GET /users/:id/history`.
- Fields per row: checkout id, user or asset summary, `checkoutDate`, `dueDate`, `returnedDate`, `status`, `daysOverdue`, `conditionAtCheckout`, `conditionAtReturn`, `returnNotes`.
- Unknown asset or user → 404. History of a soft-deleted asset is still available to admin.
- Employees see their own history only through `GET /checkouts`.

**UI:** "History" section on the asset page and the user page with pagination and empty state.

**Tests:** order, pagination, 404, employee 403, fields, N+1 check (one query count for a page).

**Sprint 2 extras (not stories):** performance pass in the separate `assetbox_perf` database (2 h timebox), client `lib/dates.ts`, general `/api` limiter (1000 / 15 min / IP, off in tests).

---

# SPRINT 3

## US8 — Condition logs (3 pts)

*As an admin I record an asset's condition over time.*

**API**
- `POST /assets/:id/condition` (admin). Strict body: `condition`, `notes`. DAMAGED or NEEDS_REPAIR requires notes (1–500). Notes max 500.
- Refused on `CHECKED_OUT`, `RETIRED` and deleted assets (409 / 404).
- The update is one conditional statement: `updateMany` where `{ id, isDeleted: false, status: { in: [AVAILABLE, UNDER_REPAIR] } }`. A bad condition sets status `UNDER_REPAIR` in the same statement. A GOOD or FAIR condition does **not** change the status (an `UNDER_REPAIR` asset returns to `AVAILABLE` only through the status endpoint, US9). Invariant: never `AVAILABLE` with a bad condition (Race C test).
- Writes a ConditionLog in the same transaction.
- `GET /assets/:id/condition-logs` (admin, paginated, `createdAt desc, id desc`): condition, notes, created by (name), created at.
- `PUT /assets/:id` still rejects `condition`.

**UI:** "Record condition" dialog and a condition history list on the asset page. Dashboard key invalidated after a successful record.

**Tests:** each refused state, bad condition → `UNDER_REPAIR`, notes rule, log order and pagination, race: condition update vs status change, employee 403.

---

## US9 — Asset status rules (5 pts)

*As an admin I move assets between statuses safely.*

**API:** `PATCH /assets/:id/status` (admin). Strict body: `{ status }`. Rules in one function `canChangeStatus(asset, target)`:

| From → To | Result |
|---|---|
| AVAILABLE → UNDER_REPAIR, RETIRED | allowed |
| UNDER_REPAIR → AVAILABLE | only if condition is GOOD or FAIR (otherwise 409) |
| UNDER_REPAIR → RETIRED | allowed |
| RETIRED → UNDER_REPAIR | allowed |
| RETIRED → AVAILABLE | **not allowed** (409) |
| CHECKED_OUT → anything | never manual (409) |
| any → same status | 409 |
| any → CHECKED_OUT | 400 |

- Exact conditional writes: UNDER_REPAIR → AVAILABLE uses `where { id, isDeleted: false, status: "UNDER_REPAIR", condition: { in: ["GOOD","FAIR"] } }`; all other changes use `where { id, isDeleted: false, status: <expected> }`. Count 0 → re-read and answer 404 or 409.
- The admin asset detail returns `allowedStatuses` (from the same function). Employees never get it.
- `PUT /assets/:id` cannot change status.

**UI:** status control showing only allowed targets, with confirmation for RETIRED.

**Tests:** the full transition table (every pair), same-status 409, CHECKED_OUT cases, invariant, three races (A, B, C), employee 403, deleted asset 404.

---

## US10 — Overdue alerts (8 pts)

*As an admin and as the borrower I am told when equipment is overdue.*

**Job:** `runOverdueCheck({ now?, sendEmail?: SendEmailFn | null, batchSize? })`.
- Reads no env (batch default 100). The scheduler (`node-cron`, `OVERDUE_CRON`, default `0 9 * * *`, plus a run at startup when `RUN_OVERDUE_ON_STARTUP=true`) passes the real email function only if `EMAIL_ENABLED`.
- Selects open checkouts that are overdue (`overdueWhere(now)`, the only overdue definition) **and** not notified within the repeat window: `overdueNotifiedAt` is null or before `cutoff = startOfPktDay(now) − (OVERDUE_REPEAT_DAYS − 1) days`. Batches ordered `dueDate asc, id asc`.
- Per checkout: create an `OVERDUE` in-app notification for the borrower (`Equipment overdue: <assetName> (<assetTag>) was due on <date PKT>.`) and, if enabled, send an email (subject `AssetBox: equipment overdue (<assetTag>)`, link exactly `${CLIENT_URL}/notifications`, recipient read from the database only).
- `overdueNotifiedAt` is set **only after the email succeeded or when email is disabled**. An email failure never stops the job.
- Circuit breaker after 5 consecutive email failures. At most 200 emails per run. Delivery is at-least-once.
- Admin summary: one `OVERDUE_SUMMARY` notification (and email) per admin per PKT day, at most 50 rows, no email addresses inside. It is the first email dropped when the cap or the breaker applies.
- One instance only: an `isRunning` guard prevents overlapping runs.
- Email: nodemailer, `secure` only on port 465, otherwise `requireTLS: true`; transport created lazily and closed on shutdown. Mailtrap in development.
- `daysOverdue` (via `pktDayDiff`, minimum 1 when overdue) appears in admin and employee checkout responses.

**Tests (groups J, N, E):** env parsing; overdue boundary (`dueDate == now` is not overdue); repeat window around PKT midnight; email failure keeps `overdueNotifiedAt` null; breaker; 200 cap; summary once per day; `isRunning` guard; disabled email; fixed `now`; extend resets the window; recipients come from the database. Perf: `seed-perf.ts --open-overdue N` and `scripts/run-overdue.ts` (only on `assetbox_perf`).

---

## US15 — In-app notifications (3 pts)

*As a user I see my notifications.*

**API**
- `GET /notifications` (any role, own only, paginated, `createdAt desc, id desc`). Filter `unread=true`. When `unread=true`, `meta.unreadCount = meta.total`.
- `PATCH /notifications/:id/read`: own only. Another user's notification → **404**. Marking an already read one is a no-op success.
- No mark-all-read and no cleanup job.

**UI:** bell in the header using `GET /notifications?unread=true&pageSize=1` (polls every 60 s; 120 s if tight), a badge with the unread count, and a `/notifications` page open to all roles. Clicking a notification marks it read and does **not** navigate. Employees see: Assets, My checkouts and the bell.

**Tests:** own only, other user 404, unread filter and count, pagination, idempotent read, no token 401.

---

## US17 — Extend due date (2 pts)

*As an admin I extend a due date.*

**API:** `PATCH /checkouts/:id/extend` (admin). Strict body: `{ dueDate }` (`YYYY-MM-DD`).
- Only open checkouts. The new date must be later than the current due date and within 365 whole PKT days of the checkout date. Server builds 23:59:59 PKT.
- Resets `overdueNotifiedAt` to null.
- Optimistic write: `updateMany` where `{ id, returnedDate: null, dueDate: <value read> }`. Count 0 → re-read: 404, or 409 "already returned", or 409 "checkout changed, please reload".
- Log line with admin id, checkout id, old and new date (no personal data).
- Known limitation: the original due date is not kept.

**UI:** "Extend" dialog on open checkouts (min and max date).

**Tests:** each refusal, reset of `overdueNotifiedAt`, race: two extends at once (one wins), race: extend vs return, employee 403.

---

# SPRINT 4

## US11 — Dashboard (5 pts)

*As an admin I see the state of the inventory at a glance.*

**API:** `GET /dashboard/stats` (admin only; employee 403; no token 401). Shape:
`assets.total`, `assets.byStatus` (all four keys, zero when empty), `checkouts.open`, `checkouts.overdue`, `topOverdue` (at most 5 of `{ checkoutId, assetTag, assetName, borrowerName, dueDate, daysOverdue }`, `dueDate asc, id asc`, no emails). Optional (first to drop): `assets.byCategory`.
- Deleted assets are not counted. `assets.total` equals the sum of `byStatus`. `checkouts.open` equals active plus overdue. `overdue` uses `overdueWhere(now)`.
- The service takes `now`. Four parallel queries (`count`, `groupBy`, `topOverdue`) in `Promise.all`, no loops, no N+1.

**UI:** cards (total, available, checked out, under repair, retired, open, overdue), status list, top overdue list with fixed links only, loading/empty/error states. One query-key constant, invalidated after check-out, return, extend, record condition, status change, create asset and delete asset.

**Tests:** shape, sum equals total, open equals active + overdue, fixed `now`, order and limit, no emails, employee 403.

---

## US12 — Responsive polish (3 pts)

- Layouts work at 360, 768 and 1280 px with no horizontal page scroll.
- Loading, empty and error states on every page. 404 page. React error boundary (own small class component).
- Labels, correct input types and `autocomplete` on every form. Confirmation on destructive actions.
- One date format via `lib/dates.ts` (instants in PKT, date-only values with `timeZone: "UTC"`).
- Keyboard: Escape closes dialogs, visible focus, focus moves into a dialog on open. `document.title` per page.
- Asset list and "My checkouts" filters kept in the URL, validated with Zod `safeParse` and defaults (a bad URL value never crashes the page).
- No inline `style`. Bundle size recorded; `React.lazy` for admin pages if the main chunk is above 500 kB. Custom favicon replaces the Vite template one.

---

## US14 — Employee self-service UI (3 pts)

- `/my-checkouts` with tabs Active, Overdue, Returned (server scopes to the signed-in user). Asset name is plain text, never a link. Empty state per tab.
- Role landing: admin → `/dashboard`, employee → `/my-checkouts`. A user opening a page they may not see is redirected to their landing page. `returnTo` is honored only if the role may open it.
- Tests: employee sees only own checkouts, another `userId` → 403, dashboard → 403.
- If descoped: keep the API scoping and show a simple list without tabs.

---

## TS2 — Demo seed data (2 pts)

`npm run seed:demo` (`server/scripts/seed-demo.ts`), optional `--reset-demo`, remote needs `--remote-demo`.
- 10 assets `DEMO-001` … `DEMO-010` (6 available, 2 checked out, 1 under repair, 1 retired), 3 employees at `@demo.assetbox.local`, checkouts: 1 active, 1 overdue (inserted directly, `overdueNotifiedAt` null), 2 returned (one DAMAGED with notes → `UNDER_REPAIR`). Every asset has an initial ConditionLog. Dates are relative to `now`.
- One interactive transaction (`{ timeout: 30000 }`) with a shared tag helper that accepts a client; passwords hashed before the transaction. Fallback if the helper cannot take a client: sequential service calls and mandatory `--reset-demo`.
- Idempotent: if a `DEMO-*` serial (case-insensitive) or any demo user exists, it prints what exists and changes nothing.
- `--reset-demo` deletes only demo rows with `deleteMany` in foreign-key order. Never `TRUNCATE`.
- Local: fixed dev password, `mustChangePassword=false`. Remote: random 16-character passwords printed once, `mustChangePassword=true`.
- `assertSafeSeedTarget` plus the hostname confirmation prompt.

---

## TS3 — Deployment, README, demo (5 pts)

- Neon (direct URL), Render (API), Netlify (frontend) set up as in `docs/sprint-4.md` section 4. Build uses `npx --no-install prisma migrate deploy`; never seed or reset in a host build.
- `create-admin` run on Neon with the hostname confirmation. Production variables set only in host dashboards. `BCRYPT_ROUNDS` measured on the live host.
- `client/public/_redirects`, `_headers` with the **target CSP** (Report-Only from Day 1, enforced on Day 5), `Permissions-Policy`, HSTS checked with `curl -I`. Vite `assetsDir: "static"`, immutable cache only on `/static/*`.
- Email from Render tested on Day 1 (Mailtrap port 2525 as the fallback; result recorded).
- Verification checklist (health, generic 401, real-IP rate limit, CORS, helmet, JSON 404, 503, indexes and constraints on Neon, deep-link refresh, full flow, sleep test, headers, cache headers).
- README with 12 sections and a fresh-clone test on Day 6. Final QA matrix and a timed 8-minute demo rehearsal on Day 6.
- Auto-deploy off on Render and Netlify after the final deploy. Tag `v1.0.0` on Day 7.
- Fallback if hosting is blocked: tell the mentor and demo locally from a fresh clone.

---

## TS4 — Final security review (2 pts)

- `docs/security-review.md` with automated checks (greps for unsafe raw queries, `dangerouslySetInnerHTML`, inline styles, `localStorage` outside the token module, connection strings, `.env` files, non-exact versions, JWT `algorithms`, `console.`, single overdue definition) and the ESLint token-rule proof.
- Manual checklist: router order, JWT rules, login and password rules, validation, SQL, headers and CSP enforced, error responses, logs, secrets in history, dependencies, authorization, script guards.
- Explicit list of known limitations (also in the README).
- `npm audit` = 0 in both folders on Days 1, 5 and 7. All findings fixed or listed as limitations.

---

## 5. Known limitations (accepted)

1. JWT in `localStorage` (hence the strict CSP). 2. Client-side logout only. 3. Login limiter per IP. 4. One server instance. 5. At-least-once email. 6. Free-tier hosts sleep and the overdue job does not run meanwhile. 7. The original due date is lost after an extension.

## 6. Future work

QR codes, photo upload, CSV export, audit log, PWA, Swagger, 1-day-before reminder, employee checkout requests, multi-location, barcode, SSO, keeping the original due date, multi-instance job locking, httpOnly-cookie sessions with CSRF protection.
# Sprint 4 — Dashboard, Polish, Deployment, Release

**Dates:** Mon Jan 18 – Sun Jan 24, 2027 (module deadline Jan 24)
**Planned points:** 20
**Goal:** a deployed, secure, demo-ready AssetBox (`v1.0.0`) with an admin dashboard, an employee self-service view, demo data, a README and a security review.

| Story | Title | Points |
|---|---|---|
| US11 | Dashboard | 5 |
| US12 | Responsive polish | 3 |
| US14 | Employee self-service UI | 3 |
| TS2 | Demo seed data | 2 |
| TS3 | Deployment, README, demo | 5 |
| TS4 | Final security review | 2 |

**Capacity rule (from Sprint 3 velocity):** velocity ≥ 18 → plan as written. 14–17 → minimal US12, US11 counts only, short README, limited TS4 (the security checks in decision 27 are never dropped). < 14 → tell the mentor on Day 1.

**Day map:** D1 Mon Jan 18, D2 Tue Jan 19, D3 Wed Jan 20, D4 Thu Jan 21, D5 Fri Jan 22 (feature freeze at end of day), D6 Sat Jan 23, D7 Sun Jan 24.

---

## 1. Before Day 1 (do on the weekend, 30–45 min)

1. `main` is green in both folders: `npm run lint`, `npm run typecheck`, `npm test` (server), `npm run build`.
2. `npm audit` shows **0** vulnerabilities in both folders. If anything shows up, stop and tell me. Never run `audit fix`.
3. Write down every Sprint 3 leftover (bug, missing test, slipped task). Carry-over must be at most **half of Day 1**. If it is more, tell the mentor before starting.
4. Create the accounts: **Neon**, **Render**, **Netlify**, **Mailtrap** (already exists from Sprint 3).
5. Read the free-tier rules of each host and write the answers in your notes (do not assume):
   - Render: sleep after inactivity, wake time, whether outbound SMTP is allowed, build minutes.
   - Neon: auto-suspend after idle time, storage limit, connection limit.
   - Netlify: build minutes, whether post-processing (snippet injection, analytics) can be switched off.
6. Pick one **region** for Neon and Render (same region, as close to each other as possible).

---

## 2. Decisions

Decisions 1–18 were made earlier. Decisions 19–28 come from the Sprint 4 review.

1. **Deploy on Day 1.** First deploy uses what already exists. Every later problem is then a small problem. The final deploy is on Day 6.
2. **Build rules.** The Render build runs `npx --no-install prisma migrate deploy`. Never plain `npx prisma` (it can download a different version). Never `migrate dev`, `migrate reset` or any seed in a host build. Use `npm ci --include=dev` (the build needs TypeScript).
3. **Dashboard is admin only.** Employees land on "My checkouts". `GET /dashboard/stats` returns 403 for employees.
4. **One overdue definition.** `overdueWhere(now)` (a wrapper over `statusWhere("overdue", now)`) already exists. The dashboard reuses it. A grep proves there is one definition (Day 5).
5. **`Cache-Control: no-store` on every `/api` response.** Built in Sprint 1, verified here.
6. **One Axios failure handler** (30 s timeout). Messages:
   - timeout, network error or 503: "The server may be waking up. Please try again in a moment." plus a retry button.
   - 429: "Too many requests, wait a few minutes."
   - `PASSWORD_CHANGE_REQUIRED`: redirect to change-password.
   - 401 on any path except `/auth/login`: clear the session, show "Session expired, please log in again."
7. **`queryClient.clear()` on logout and on 401.** Multi-tab logout through the `storage` event is **required**, not optional.
8. **SPA fallback:** `client/public/_redirects` contains `/* /index.html 200`.
9. **Feature freeze at the end of Day 5 (Fri Jan 22).** After that only bug fixes, docs and the release.
10. **Release tag `v1.0.0`.** Fixes after the tag go to `v1.0.1`.
11. **Seed/reset guard is host-based** (`assertSafeSeedTarget`, built in Sprint 1). Remote targets also need the confirmation prompt (decision 21).
12. **`create-admin` is interactive** and is run once on Neon (see 4.4).
13. **Demo seed rules** are in TS2. Remote seeding needs `--remote-demo` and the hostname confirmation.
14. **Database connection errors → 503 `SERVICE_UNAVAILABLE`.** Built in Sprint 1, unit-tested here (decision 28).
15. **Remote seed transactions** use an explicit timeout (decision 24).
16. **`npm audit` on Day 1, Day 5 and Day 7** (both folders). The result must be 0 every time.
17. **Auto-deploy is turned off on both Render and Netlify after the final deploy** (Day 6).
18. **Free-tier sleep is documented** in the README. `RUN_OVERDUE_ON_STARTUP=true` in production so a woken service catches up on overdue checks.
19. **CSP is the target policy, with no escape hatch (L3).** The policy is in 4.6. No `unsafe-inline`, no `unsafe-eval`, no inline `style` attributes, no third-party scripts, fonts, CDNs or analytics. Rollout: Report-Only from Day 1 (as soon as the Render URL is known) → click through the whole app on Day 3 and again on Day 5 → **enforce on Day 5 before the freeze** → verify on Day 6. "Ship without CSP" is not an option. CSP exists only on the deployed host.
20. **Email from Render is tested on Day 1 (L9).** Send a real overdue email from the Render service through Mailtrap. If the connection is blocked, switch to Mailtrap port 2525. If it is still blocked, record this in `docs/versions.md` and the README, and demo email locally only. The result is written down either way.
21. **Remote scripts ask for confirmation (L13).** Before `create-admin` or `seed:demo` runs against a non-local database, the script prints **only the hostname and the database name** (never the full URL) and asks you to type the hostname exactly. Wrong input exits with code 1. `seed:demo` additionally needs `--remote-demo`.
22. **Static assets live in `/static` (L14).** `vite.config.ts` sets `build.assetsDir: "static"`. The immutable cache header is set only on `/static/*`. `index.html` is never cached long (`Cache-Control: no-cache`). The old idea of caching `/assets/*` is dropped because it collides with the SPA route `/assets` and Vite's default output folder.
23. **bcrypt rounds are measured on the live host (L15).** Measure the login time on Render (second request, not the wake-up request). Keep 12 if it is below about 1.5 s. Otherwise use 11. Never go below 10. Change it only through the host's `BCRYPT_ROUNDS` variable. Old hashes still verify because the rounds are stored inside each hash.
24. **Demo seed = one interactive transaction (L20).** Details in TS2. Fallback if the shared tag helper cannot take a transaction client: sequential service calls and a mandatory `--reset-demo`.
25. **Route-guard fallback (L23).** A signed-in user who opens a page they may not see is redirected to their landing page: admin → `/dashboard`, employee → `/my-checkouts`. `isSafeReturnPath` rules stay unchanged.
26. **QA and rehearsal happen on Day 6 (L26).** After the final deploy on Day 6, run the full QA matrix and a timed demo rehearsal. Day 7 is only a smoke test, final checks, the tag and submission. Fixes after Day 6 go to `v1.0.1` unless they are blockers.
27. **Known limitations are written down (L18).** `docs/security-review.md` and the README contain an explicit list (see section 10).
28. **Prisma error mapper is unit-tested, and the Neon suspend case is tested for real (L16).** Day 2.

---

## 3. Already built (verify only — L1, L2, L4)

These were built earlier. Sprint 4 only proves them again on the deployed system. Do not rebuild them.

| Item | Built in | Verify |
|---|---|---|
| `no-store` on `/api` | Sprint 1 | existing test + `curl -I` on live |
| `assertSafeTestTarget`, `assertSafeSeedTarget` | Sprint 1 | existing tests still pass |
| DB errors → 503 | Sprint 1 | unit test (Day 2) + real Neon suspend test |
| `create-admin` (interactive) | Sprint 1 | **new:** run once on Neon, with confirmation prompt |
| Token module, `/auth/me` bootstrap, 401 handling, one Axios instance | Sprint 1 | Day 3: verify, then fix messages only |
| `storage` event sync | Sprint 1 | Day 3: two tabs, log out in one |
| `overdueWhere` | Sprint 3 | grep shows one definition |

**Token storage is settled (E3):** the JWT lives in `localStorage` behind `client/src/lib/token.ts` and a strict CSP. Nothing else in the client touches `localStorage` or `sessionStorage`. Two accepted limitations are recorded in 10: any script on the page can read `localStorage`, and logout is client-side only.

---

## 4. Deployment

### 4.1 Neon (database)

- Create the project in the chosen region. Use the **direct** (not pooled) connection string and append `?sslmode=require&connect_timeout=15`.
- Record the PostgreSQL version (run `SELECT version();` once) in `docs/versions.md`.
- Never paste the connection string into a chat, a file in the repo or a terminal history. For `psql`, use:

```bash
read -rs NEON_URL
psql "$NEON_URL" -c 'SELECT version();'
unset NEON_URL
```

### 4.2 Render (API)

| Setting | Value |
|---|---|
| Root directory | `server` |
| Build command | `npm ci --include=dev && npx --no-install prisma generate && npx --no-install prisma migrate deploy && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| `NODE_VERSION` | same major as `.nvmrc` (24) |

Rules:
- The server reads `PORT` from the environment and does not pass a host to `listen`.
- Check that the `bcrypt` native module installs in the build log. If it fails, tell me. Do not switch packages without approval.
- **Secrets (L17):** generate `JWT_SECRET` and paste it straight into the Render dashboard:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

  If a secret is ever pasted anywhere else (chat, file, screenshot), rotate it.

Production variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon direct URL (set in dashboard only) |
| `JWT_SECRET` | ≥ 32 chars, random (enforced by the env schema) |
| `JWT_EXPIRES_IN` | `8h` |
| `BCRYPT_ROUNDS` | `12` (see decision 23) |
| `CLIENT_URL` | exact Netlify origin, no trailing slash |
| `EMAIL_ENABLED` | `true` after the Day 1 email test, otherwise `false` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | from the Mailtrap inbox page |
| `EMAIL_FROM` | a valid email address |
| `OVERDUE_CRON` | `0 9 * * *` |
| `OVERDUE_REPEAT_DAYS` | `3` |
| `RUN_OVERDUE_ON_STARTUP` | `true` |
| `NODE_VERSION` | `24` |

### 4.3 Netlify (frontend)

| Setting | Value |
|---|---|
| Base directory | `client` |
| Build command | `npm ci && npm run build` |
| Publish directory | `client/dist` |
| `VITE_API_URL` | `https://<api>.onrender.com/api` (baked in at build time) |
| `NODE_VERSION` | `24` (fallback `22`), or `client/.nvmrc` (L12) |

Also: turn off Netlify snippet injection and any analytics (CSP would block them and they are third-party code). Record the Node versions used by Render and Netlify in `docs/versions.md` on Day 7.

Files in `client/public/`:

`_redirects`
```
/* /index.html 200
```

`_headers` (shape; the final CSP text is in 4.6)
```
/*
  Content-Security-Policy-Report-Only: <policy from 4.6>
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/static/*
  Cache-Control: public, max-age=31536000, immutable

/index.html
  Cache-Control: no-cache
```

On Day 5 the first header name changes to `Content-Security-Policy` (enforce). Check with `curl -I` whether Netlify already sends HSTS. Do not assume: if it does not, add `Strict-Transport-Security: max-age=31536000`.

### 4.4 First-deploy order (Day 1)

1. Neon project → copy the direct URL.
2. Render service with all variables (`CLIENT_URL` can be a placeholder for now) → first deploy → `/api/health` returns 200.
3. `create-admin` on Neon:

```bash
cd /d/AssetBox/assetbox/server
read -rs DATABASE_URL && export DATABASE_URL
npm run create-admin
unset DATABASE_URL
```

   The script shows the hostname and database name and asks you to type the hostname (decision 21).
4. Netlify site with `VITE_API_URL` → deploy → note the Netlify origin.
5. Put the real origin into Render `CLIENT_URL` → redeploy Render.
6. Add `_headers` (Report-Only, with the Render URL in `connect-src`), `_redirects` and `assetsDir: "static"` → commit → push → Netlify rebuilds.
7. Log in on the live site, open a deep link, refresh.
8. Email test from Render (decision 20). Method: create a test asset in the live app, insert one overdue checkout for the admin with `psql` (I will give you the exact SQL on the day), set `EMAIL_ENABLED=true`, restart the service (`RUN_OVERDUE_ON_STARTUP=true` runs the job), then check the Render log and the Mailtrap inbox. Delete the test data with SQL afterwards.
9. `npm audit` in both folders = 0.

### 4.5 Fallback if hosting is blocked

Tell the mentor the same day. Demo locally from a fresh clone (the README's local-setup section is then the main deliverable).

### 4.6 CSP target policy

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://YOUR-API.onrender.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

- Replace `YOUR-API.onrender.com` with the real API host.
- Report-Only first; violations show in the browser console. Click through every page, every dialog and every error state.
- If something is blocked, fix the code. Do not loosen the policy.

### 4.7 Free-tier behaviour (document in README)

- The API sleeps when idle and the first request can take a long time. The login page shows the "server may be waking up" message and a retry.
- Neon suspends the database when idle. The first query after that may fail with a connection error (503) and then succeed.
- The overdue job does not run while the API sleeps. `RUN_OVERDUE_ON_STARTUP=true` makes it run when the service wakes.
- Wake the API at least 5 minutes before any demo.

---

## 5. Stories

### US11 — Dashboard (5 pts)

**API: `GET /api/dashboard/stats`** (admin only; employee 403; no token 401)

```json
{
  "success": true,
  "data": {
    "assets": { "total": 10, "byStatus": { "AVAILABLE": 6, "CHECKED_OUT": 2, "UNDER_REPAIR": 1, "RETIRED": 1 } },
    "checkouts": { "open": 2, "overdue": 1 },
    "topOverdue": [
      { "checkoutId": 5, "assetTag": "AB-0005", "assetName": "Dell XPS 13", "borrowerName": "Ali Khan", "dueDate": "2027-01-15T18:59:59.000Z", "daysOverdue": 3 }
    ]
  }
}
```

Acceptance criteria:
- `byStatus` always contains all four keys (zero when empty). Deleted assets are not counted.
- `assets.total` equals the **sum of `byStatus`**.
- `checkouts.open` = open checkouts (`returnedDate` null). `checkouts.overdue` uses `overdueWhere(now)`. `open` equals the active count plus the overdue count from `GET /checkouts` (L25).
- `topOverdue`: at most 5, ordered `dueDate asc, id asc`, `take: 5`. Fields are exactly those above. **No emails** are returned. `daysOverdue` uses `pktDayDiff` (minimum 1).
- The service takes `now` as a parameter (tests use a fixed `now`).
- Queries: `count`/`groupBy` and the `topOverdue` query run in `Promise.all` (4 parallel queries, no loops, no N+1). Record local and live timing (L30). Do not raise `connection_limit` beyond what the Neon free tier allows.
- Optional (first to drop): `assets.byCategory`.

**UI** (admin landing page `/dashboard`):
- Cards: total assets, available, checked out, under repair, retired, open checkouts, overdue.
- Status breakdown as a list with numbers (a `<progress>` element is allowed; **no inline `style`**).
- "Top overdue" list: asset tag, name, borrower, due date (PKT), days overdue. Links go to fixed routes only (for example `/checkouts?status=overdue`), never built from user data.
- Loading, empty and error states with the retry button.
- **Cache invalidation (L24):** one query-key constant for the dashboard. It is invalidated after check-out, return, extend due date, record condition, status change, create asset and delete asset.
- `staleTime` 30 s (project default).

### US12 — Responsive polish (3 pts)

Checklist (start states, error boundary and 404 page on Days 3–4; **Day 5 is the stop line, no extra days** — L29):
- Layout works at **360 px, 768 px and 1280 px**: no horizontal scroll (tables scroll inside a container or become cards), buttons are easy to tap.
- Every list and page has loading, empty and error states.
- 404 page for unknown routes. A React **error boundary** (own small class component, no new package) with a friendly message and a reload button.
- Forms: every input has a label, correct `type`, `autocomplete` (`username`, `current-password`, `new-password`) and visible validation errors.
- Destructive actions (delete asset/category, deactivate user, return, retire) ask for confirmation.
- **One date format everywhere** using `client/src/lib/dates.ts`: instants shown in PKT (`Intl`, `timeZone: "Asia/Karachi"`), date-only values (purchase date) formatted with `timeZone: "UTC"` (L8). Never `toISOString()` for "today".
- Keyboard: dialogs close with Escape, focus is visible, focus moves into a dialog when it opens.
- `document.title` is set per page.
- **Filters kept in the URL (L10):** the asset list (search, status, category, page) and the "My checkouts" tab/page read from `URLSearchParams`, validated with Zod `safeParse` and defaults. A bad URL value falls back to the default and never crashes the page.
- Record the production bundle size. If the main chunk is above 500 kB, use `React.lazy` for the admin pages (L32).
- Replace the Vite template favicon (`vite.svg`) with a small custom one in `client/public`.
- No inline `style` attributes or `style={{}}` (CSP).

### US14 — Employee self-service UI (3 pts)

- Route `/my-checkouts` with tabs **Active**, **Overdue**, **Returned** (they call `GET /checkouts?status=...`; the server scopes to the signed-in employee, the client never sends another `userId`).
- Rows show asset name (nested `asset` object from the Sprint 2 shape), asset tag, category, check-out date, due date, returned date, status badge and `daysOverdue` for overdue.
- Without a status filter the order is `checkoutDate desc, id desc` (L5). The exact-key test from Sprint 2/3 is not changed.
- **The asset name is plain text, never a link** (RETIRED and deleted assets return 404 for employees).
- Empty state per tab ("Nothing here yet").
- Employee menu: Assets, My checkouts, bell. Admin pages are hidden and guarded (decision 25).
- Login landing: admin → `/dashboard`, employee → `/my-checkouts`. A valid `returnTo` (`isSafeReturnPath`) is honored only if the role may open it.
- Tests: employee sees only own checkouts, employee passing another `userId` gets 403, employee `GET /dashboard/stats` gets 403.
- If descoped: keep the API scoping and show a simple list without tabs.

### TS2 — Demo seed data (2 pts)

Command: `npm run seed:demo` (file `server/scripts/seed-demo.ts`). Optional flag `--reset-demo`. Remote needs `--remote-demo`.

Data:
- 10 assets `DEMO-001` … `DEMO-010` with real asset tags from the normal tag helper: **6 AVAILABLE, 2 CHECKED_OUT, 1 UNDER_REPAIR, 1 RETIRED**.
- 3 employees with emails at `@demo.assetbox.local`.
- Checkouts: 1 active (due in about 7 days), 1 overdue (checked out about 10 days ago, due about 3 days ago, inserted directly, `overdueNotifiedAt` null), 2 returned with condition logs. One of the returned items came back `DAMAGED` with notes, so that asset is `UNDER_REPAIR`.
- **Every demo asset gets an initial ConditionLog.**
- All dates are relative to `now` through the PKT helpers.

Rules (L20, decisions 21 and 24):
- **One interactive transaction** (`prisma.$transaction(async (tx) => ...)`, `{ timeout: 30000 }`) using the `tx` client. The tag generator is a shared helper that accepts a client. **Day 4, first 15 minutes:** check that the Sprint 1 asset code can be reused this way. If not, use the fallback: sequential service calls, and `--reset-demo` becomes mandatory before re-seeding.
- Passwords are hashed **before** the transaction starts (bcrypt is slow).
- **Idempotent:** if any serial `DEMO-*` (case-insensitive) or any `@demo.assetbox.local` user exists, print what exists and exit without changes (exit 0), unless `--reset-demo` is given.
- `--reset-demo` deletes only demo rows, using `deleteMany` in foreign-key order (notifications, condition logs, checkouts, assets, users). Never `TRUNCATE`.
- Local: fixed dev password, `mustChangePassword=false`. Remote: random 16-character passwords printed **once**, `mustChangePassword=true`.
- `assertSafeSeedTarget(url, { allowRemote })` plus the hostname confirmation prompt (decision 21).
- Tests: second run changes nothing; counts match; one overdue and one active open checkout; the damaged asset is `UNDER_REPAIR`; guard refuses remote without `--remote-demo`.

### TS3 — Deployment, README, demo (5 pts)

- Everything in section 4 done and verified (section 7).
- Fresh-clone test on Day 6 (see Day 6).
- README (section 11).
- 8-minute demo script rehearsed with a timer (section 12).
- Tag `v1.0.0` on Day 7.

### TS4 — Final security review (2 pts)

Output: `docs/security-review.md` (section 10). Automated checks plus a manual checklist, run on Day 5 (draft) and Day 6 (final). All findings are fixed or written as known limitations.

---

## 6. Day plan

**Day 1 — Mon Jan 18: plan + first deploy**
- Planning (max 1 h): read this file, list Sprint 3 leftovers.
- Section 4.4 steps 1–9 (Neon, Render, `create-admin` on Neon, Netlify, CSP Report-Only, email test, audit).
- Delete the Vite template leftovers if any remain.
- Done when: live login works, `/api/health` is 200, CSP is Report-Only, email result is recorded, audits are 0.
- May slip: email test (but only to Day 2).

**Day 2 — Tue Jan 19: US11 API**
- `GET /dashboard/stats` + service with `now` + tests (sum equals total, open equals active+overdue, fixed `now`, employee 403).
- Prisma error mapper unit test, one test per error class (decision 28).
- **Neon suspend test:** after the idle time given in Neon's rules, call a DB route on the live API. A 503 first and success on retry is fine. A 500 means fix the mapper.
- Measure live login time and set `BCRYPT_ROUNDS` (decision 23).
- Done when: tests green, live endpoint works with an admin token.

**Day 3 — Wed Jan 20: US11 UI + client hardening (Checkpoint 1)**
- Dashboard page and cache invalidation constant.
- Axios handler: verify, then fix messages (decision 6). `queryClient.clear()` on logout/401. Two-tab logout check.
- Filters in the URL for assets and My checkouts (L10).
- Start US12: states, error boundary, 404.
- Click through the app with the CSP console open.
- Redeploy.
- **Checkpoint 1:** dashboard live, deploy healthy. If not, apply scope guard now.

**Day 4 — Thu Jan 21: US14 + TS2**
- 15-minute check of the tag helper, then `seed-demo.ts` + tests + hostname confirmation helper.
- `/my-checkouts` tabs, role landing, route-guard fallback.
- Two-browser check (admin and employee at the same time).
- Continue US12.

**Day 5 — Fri Jan 22: finish, enforce, freeze (Checkpoint 2)**
- Finish US12. This is the stop line.
- Route-matrix test updated (dashboard, my-checkouts).
- Click through every page with CSP Report-Only, fix violations, then **enforce CSP**.
- `seed:demo --remote-demo` on Neon. Log in as each demo employee, change their passwords yourself (L21).
- Run the verification checklist (section 7), `npm audit` ×2, draft the security review.
- **Feature freeze at end of day.**
- **Checkpoint 2:** everything works on live with CSP enforced.

**Day 6 — Sat Jan 23: review, README, final deploy, QA**
- Finish `docs/security-review.md`.
- README.
- **Fresh-clone test:** clone into a new folder, `npm ci` in both, create `.env` files, run lint/typecheck/test/build in both. Follow only the README.
- Final deploy. Turn **auto-deploy off** on Render and Netlify (L19).
- Full QA matrix and timed demo rehearsal (decision 26).
- Triage: blockers get fixed, everything else goes to the `v1.0.1` list.

**Day 7 — Sun Jan 24: release**
- Smoke test on live (login, one check-out, one return, dashboard).
- Fill the blanks in `docs/versions.md` (npm, git, Neon PG, Render/Netlify Node) (L28).
- Final `npm audit` ×2, secret scan, clean `git status`.
- Tag and push `v1.0.0`. Submit.
- Prepare the demo (L22). Retro.

---

## 7. Verification checklist

Run a first pass on Day 1, the full list on Day 5, and the live items again on Day 6.

1. `/api/health` returns 200. **This does not prove the database works (L27).** The login test (item 2) does.
2. Valid login returns 200. Wrong password and unknown email return the same generic 401.
3. **Rate limit with real IP:** send 11 bad logins from your computer → the 11th returns 429. Then check that a phone on mobile data can still log in (proves the limiter sees real client IPs, `trust proxy` = 1). Your own IP is locked for 15 minutes. **Never do this within 15 minutes before a demo.**
4. CORS: a request with `Origin: https://evil.example` gets no `Access-Control-Allow-Origin`. A preflight from the real Netlify origin returns 204.
5. Helmet headers are present, no `X-Powered-By`.
6. Unknown `/api/...` route returns JSON 404 with no stack trace. A 500 never shows internals.
7. **Indexes and constraints on Neon (L7)** using `psql` with `read -rs`:
   - `\d "Checkout"`: `one_open_checkout_per_asset`, index `[returnedDate, dueDate]`, indexes on `assetId`, `userId`.
   - `\d "Asset"`: `asset_serial_unique_active`, `asset_price_nonnegative`, indexes `[categoryId]`, `[isDeleted, status]`.
   - `\d "Category"`: `category_name_lower_unique`.
   - `\d "ConditionLog"`: index `[assetId, createdAt]`.
   - `\d "Notification"`: index `[userId, isRead, createdAt]`.
8. Deep-link refresh on `/assets`, `/my-checkouts` and `/dashboard` works (no 404 from Netlify).
9. Full flow on live: create category → create asset → create employee → check out → overdue notification and email (demo row) → return with condition → history → dashboard numbers change.
10. Sleep test: leave the API idle, then open the site. The "waking up" message appears and the retry works.
11. Time check-out and return on live (note the numbers).
12. Secret scan: `git log --all --oneline -- "*.env"` prints nothing. `git ls-files | grep -E "\.env"` prints only `.env.example` files.
13. `curl -I https://<netlify-site>` shows HTTPS, HSTS (add if missing), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP.
14. CSP enforced: no violations in the console across the whole app.
15. `Cache-Control`: `index.html` is `no-cache`, `/static/*` is immutable, API responses are `no-store`.
16. Login time on Render recorded (decision 23).
17. Email from Render result recorded (decision 20).

---

## 8. Tests (server unless stated)

- Dashboard: shape, four status keys, sum equals total, `open` equals active+overdue from `GET /checkouts`, fixed `now`, `topOverdue` order/limit/no emails, employee 403, no token 401.
- Employee checkouts: own only, other `userId` 403, exact keys unchanged, default order.
- Safety: `assertSafeTestTarget`, `assertSafeSeedTarget`, hostname confirmation helper (right/wrong input), `isSafeReturnPath` (client).
- Route matrix updated for the new routes.
- Prisma error mapper: each error class and code → expected status/code; unknown errors → 500.
- Demo seed: idempotency, counts, invariants.
- Client: the existing lint rules still fail on a deliberate `localStorage` use outside `lib/token.ts`.
- **TZ runs:** the full server suite under `TZ=UTC`, `TZ=Asia/Karachi` and `TZ=America/Los_Angeles` (same as Sprint 1 Day 7).

---

## 9. Performance (2 h timebox)

- Use the `assetbox_perf` database only (never the dev DB).
- `seed-perf.ts --open-overdue 1000`; run a local server with the perf URL set through `read -rs DATABASE_URL && export DATABASE_URL`, and `unset` afterwards.
- Add 500 checkouts for one user with `psql`: `INSERT ... SELECT ... FROM generate_series(1, 500)`.
- Record: dashboard time (local and live), `GET /checkouts` for that user, login time, bundle size. Dashboard must stay fast (4 parallel queries); if one query is slow, look at its `EXPLAIN` before changing anything.
- Do not raise connection limits beyond the Neon free tier.

---

## 10. `docs/security-review.md`

**Automated checks** (paste the commands and results):

```bash
git grep -nE "queryRawUnsafe|executeRawUnsafe" -- server
git grep -n "dangerouslySetInnerHTML" -- client/src
git grep -nE "style=\{\{|style=\"" -- client/src
git grep -nE "localStorage|sessionStorage" -- client/src
git grep -nE "postgres(ql)?://[^ ]*:[^ ]*@" -- . ":!*.example" ":!docs"
git ls-files | grep -E "\.env"
git grep -nE '"[~^]' -- server/package.json client/package.json
git grep -n "algorithms" -- server/src
git grep -nE "console\." -- server/src client/src
git grep -nE "overdueWhere|statusWhere" -- server/src
```

Expected: the first three return nothing; `localStorage` appears only in `client/src/lib/token.ts`; the connection-string pattern returns nothing; `.env` list shows only `.env.example` files; the version grep returns nothing (exact versions); `algorithms` shows `jwt.verify` pinned to `["HS256"]` (and signing with HS256); `console.` returns nothing outside `scripts/`; the overdue definition exists once.

Also: prove the ESLint token rule once with a deliberate violation (then revert).

**Manual checklist:**
- Every router order: `authenticate` → `requirePasswordChanged` → `requireRole` (route-matrix test passes).
- JWT secret ≥ 32 characters enforced by the env schema; `JWT_EXPIRES_IN=8h`; server reloads the user on each request and rejects tokens issued before `passwordChangedAt`.
- Login: generic 401, dummy bcrypt compare, limiter on failures, separate limiters for change/reset password.
- Password rules (8–72 bytes), temporary passwords shown once with `no-store`.
- Input: Zod strict objects, unknown query keys rejected, body size limit, pagination caps.
- SQL: Prisma only, no unsafe raw queries, `%`/`_` search tested.
- Headers: helmet, CORS limited to `CLIENT_URL`, HSTS, CSP enforced, `Permissions-Policy`.
- Error responses: no stack traces, no internals, DB errors map to 503.
- Logs contain no emails, tokens, passwords or request bodies.
- Secrets: nothing in git history, `.env` files ignored, production values only in host dashboards.
- Dependencies: exact versions, `npm audit` = 0 in both folders, no new packages added in Sprint 4.
- Authorization: employees cannot read other users' data, RETIRED/deleted assets return 404 for employees, notifications of other users return 404.
- Scripts: seed and admin scripts are blocked on remote databases without the flag and hostname confirmation.

**Known limitations (written in the document and the README):**
1. The token is in `localStorage`, so any script running on the page could read it. This is why the strict CSP is mandatory.
2. Logout is client-side only; a stolen token works until it expires (8 h) or the password changes.
3. The login limiter is per IP; one attacker can lock out an office that shares an IP for 15 minutes.
4. One server instance only (the overdue job relies on it).
5. Overdue emails are at-least-once (a rare duplicate is possible).
6. Free-tier hosts sleep; the overdue job does not run during sleep.
7. After "extend due date", the original due date is not kept.

---

## 11. README (12 sections, in this order)

1. What AssetBox is (include the line: "AssetBox is an authenticated internal dashboard with no SEO needs and a scheduled background job, so a React SPA with a dedicated Express API was chosen over Next.js.")
2. Live demo (URL; "live demo credentials are given separately"; local demo uses the seeded dev accounts) and the free-tier sleep note
3. Features (admin and employee)
4. Tech stack and why (exact versions live in `docs/versions.md`)
5. Architecture (folder overview, link to `docs/er-diagram.md`)
6. Run locally (prerequisites, clone, `npm ci` in both folders, `.env` from `.env.example`, create databases, `prisma migrate deploy`, `create-admin`, optional `seed:demo`, start both)
7. Environment variables (table, no real values)
8. Scripts and commands (server and client)
9. API overview (endpoint table, envelope, error codes)
10. Security (summary, link to `docs/security-review.md`, known limitations)
11. Testing (how to run, the test database guard, TZ runs) and deployment (Neon, Render, Netlify, steps, auto-deploy off)
12. Known limitations and future work (QR codes, photo upload, CSV export, audit log, PWA, Swagger, 1-day-before reminder, employee checkout requests, multi-location, barcode, SSO)

Every command in the README is tested from the fresh clone on Day 6.

---

## 12. Final QA matrix and demo

**QA matrix (Day 6, on the live site)**

| Area | Admin | Employee |
|---|---|---|
| Login, wrong password, change password | ✔ | ✔ |
| Refresh keeps session; logout in one tab logs out the other | ✔ | ✔ |
| Landing page | dashboard | my checkouts |
| Assets list: search, filter, pagination | all (incl. serial) | no RETIRED/deleted |
| Asset create/edit/delete | ✔ | hidden, API 403 |
| Categories, employees | ✔ | hidden, API 403 |
| Check-out, return, extend | ✔ | hidden, API 403 |
| Condition and status changes | ✔ | hidden |
| History pages | ✔ | own only |
| Notifications and bell | ✔ | ✔ |
| Dashboard | ✔ | 403 |
| 404 page, error boundary, waking-up message | ✔ | ✔ |

Run the matrix at 360, 768 and 1280 px for the main pages. Record anything that fails with its fix or its `v1.0.1` label.

**Demo script (8 minutes, rehearse with a timer on Day 6)**
1. (0:30) What AssetBox is, the two roles.
2. (1:00) Admin login, dashboard numbers.
3. (1:30) Create an asset (category, tag generated), search and filter.
4. (1:30) Check out to an employee with a due date; try to check it out again (conflict).
5. (1:00) The overdue demo row: bell notification and the email in Mailtrap.
6. (1:00) Return with a bad condition; the asset goes to repair; condition history.
7. (0:30) Employee login in a second browser: only own checkouts, no admin pages.
8. (0:30) Security highlights (CSP, limiter, generic errors) and the known limitations.
9. (0:30) Questions buffer.

**Before the demo (L22):**
- Wake the API at least 5 minutes before.
- Reset the demo row so the email fires again:

```sql
UPDATE "Checkout" SET "overdueNotifiedAt" = NULL WHERE id = <demo overdue id>;
```

  Then restart the Render service (`RUN_OVERDUE_ON_STARTUP=true` runs the job). Run SQL with `psql` and `read -rs`, as in 4.1.
- Do not run the rate-limit test in the 15 minutes before.
- README says: "local only" for fixed dev passwords; live demo credentials are given to the mentor privately.

---

## 13. Scope guard, Definition of Done, future work, retro

**Scope guard (drop in this order, only if a checkpoint is missed):**
1. US12 extras (`React.lazy`, custom favicon, extra keyboard polish).
2. US11 reduced: counts only (drop `topOverdue`, `byCategory`).
3. US14 UI reduced to a simple list without tabs (API scoping stays).
4. README shortened (never drop sections 6, 7 and 10).
5. `--reset-demo` (unless the decision 24 fallback is in use, then it is mandatory).

**Never dropped:** deployment, CSP (enforced), multi-tab logout, the security review checks, `npm audit` = 0, all earlier security acceptance criteria.

**Definition of Done**
- Lint, typecheck, tests and build are green in both folders.
- `npm audit` = 0 in both folders; no new packages were added.
- Every new screen has loading, empty and error states.
- Security criteria of the story are met and covered by tests where possible.
- Docs updated (`README`, `docs/security-review.md`, `docs/versions.md`).
- Committed with a clear message; `main` deploys healthy.

**Future work (written in README, not built):** QR codes, photo upload, CSV export, audit log, PWA, Swagger, 1-day-before reminder, employee checkout requests, multi-location, barcode, SSO, keeping the original due date after extension, multi-instance job locking, httpOnly-cookie sessions with CSRF protection.

**Retro questions:** What slowed me down most? Which decision saved the most time? Which rule caught a real bug? What would I change in the process for the next project? What is the first thing on the `v1.0.1` list?
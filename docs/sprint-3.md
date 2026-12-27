# Sprint 3: Condition Logs, Status Rules, Overdue Alerts and Notifications

**Dates:** Mon Jan 11 to Sun Jan 17, 2027 (Module 3 deadline: Jan 17)
**Capacity:** 21 points (US8 3, US9 5, US10 8, US15 3, US17 2)
**Process:** Solo Scrum. Mentor = Product Owner. Daily log at the bottom.
**Sprint goal:** The admin can record asset condition and change asset status under strict rules, and the system detects overdue checkouts by itself, tells the borrower (in-app and by email) and the admins, without repeating itself too often, without crashing when email fails, without ever leaving an asset in a contradictory state, and without being slow with thousands of rows.

---

## 0. Before Day 1 (Sun Jan 10)
- [ ] Sprint 2 retro done, real velocity written in `sprint-2.md`
- [ ] `main` is green: lint, typecheck, test on both projects
- [ ] `npm audit` shows 0 in `server/` and `client/`
- [ ] `git pull`, create the Sprint 3 board column and move the 5 stories in
- [ ] List what Sprint 2's scope guard pushed here (possible items: history UI, users edit form, performance numbers, `TZ` test runs). These count against the carry-over limit below

Carry-over from Sprint 2 may use at most Day 1 morning. If more is left, stop and re-plan.

---

## 1. Capacity rule (decide on Mon Jan 11 using Sprint 2 velocity)

| Sprint 2 velocity | Plan |
|---|---|
| 18 or more | Plan as written (21 points) |
| 14 to 17 | Drop US17 (move to Sprint 4 "if time") and the admin summary email |
| Below 14 | Tell the mentor. Ship US9, US10 core and US15 API only. US8 UI, US15 UI and US17 move to Sprint 4 |

US10 is the riskiest story. If Day 4 ends without a working email path, apply the scope guard (section 13) immediately.

---

## 2. Stories (from `docs/product-backlog.md`)

| ID | Story | Pts | Depends on |
|---|---|---|---|
| US8 | Condition logs | 3 | Sprint 2 (ConditionLog written at check-out and return) |
| US9 | Asset status rules | 5 | Sprint 1 assets, Sprint 2 check-out and return |
| US10 | Overdue alerts (job + email) | 8 | Sprint 2 checkouts and `statusWhere` |
| US15 | In-app notifications | 3 | US10 creates them |
| US17 | Extend due date | 2 | Sprint 2 due-date helpers |

Order of work: US8, US9, US10, US15, US17.
The acceptance criteria are in the final `docs/product-backlog.md`. If they differ from this file, the backlog wins; fix this file before Day 1.
No new packages are needed (`node-cron` and `nodemailer` are already installed). Do not add any.
**No schema change is expected in this sprint.** `ConditionLog [assetId, createdAt]` and `Notification [userId, isRead, createdAt]` exist from Sprint 1. A new index is allowed only through a new migration, and only with an `EXPLAIN` that justifies it.

---

## 3. Decisions for this sprint

Items marked (rule) must also go into `CLAUDE.md`.

### Condition logs (US8)
1. **(rule) Manual condition update:** `POST /api/assets/:id/condition`, admin only, body `z.strictObject({ condition, notes? })`. Notes (shared text helper) are required (1 to 500 chars) when the condition is `DAMAGED` or `NEEDS_REPAIR`, optional otherwise (blank becomes null). It writes one `ConditionLog` (`checkoutId` null, `recordedById` = caller) and updates `Asset.condition`.
2. **(rule) A bad condition moves the asset to repair.** `DAMAGED` or `NEEDS_REPAIR` sets the asset to `UNDER_REPAIR` **in the same update** (same rule as return). A good condition (`GOOD`, `FAIR`) only changes the condition; the admin then sets `AVAILABLE` through the status endpoint.
3. **(rule) Condition cannot be updated while the asset is `CHECKED_OUT`, `RETIRED` or deleted** (409, or 404 for missing or deleted). The condition at return is recorded by the return flow.
4. **Condition history:** `GET /api/assets/:id/condition-logs`, admin only, paginated (`pageSize` 1 to 50, default 10), newest first (`createdAt desc, id desc`). Items contain `id`, `condition`, `notes`, `checkoutId`, `createdAt`, `recordedBy: { name }`. No emails. Employees get 403. A deleted asset gives 404; an admin can read the logs of a `RETIRED` asset.

### Status rules (US9)
5. **(rule) Transition table.** The only code that decides a manual status change is one pure function `canChangeStatus(asset, target)`. It is used by the endpoint and by the admin asset detail response (`allowedStatuses`), so the UI never duplicates the table.

| From \ To | AVAILABLE | UNDER_REPAIR | RETIRED |
|---|---|---|---|
| AVAILABLE | 409 (same) | allowed | allowed |
| UNDER_REPAIR | allowed **only if condition is GOOD or FAIR** | 409 (same) | allowed |
| RETIRED | **409** (must go through repair first) | allowed | 409 (same) |
| CHECKED_OUT | 409 | 409 | 409 (return the asset first) |

6. **(rule) `CHECKED_OUT` is never a valid target.** The body schema only accepts `AVAILABLE`, `UNDER_REPAIR`, `RETIRED`; anything else gives 400. Order of checks: validation (400), then lookup (404), then rules (409).
7. **(rule) `PUT /assets/:id` cannot change `status` or `condition`** (strict schema, 400). This exists from Sprint 1; Sprint 3 only keeps the test. Status changes only through `PATCH /assets/:id/status`, condition only through the condition endpoint (and return).
8. **(rule) All asset changes are conditional single-row updates** (`updateMany` with the expected current state in `where`, then `count === 1`), never read-then-write. If `count` is 0, re-read once to answer 404 (missing or deleted) or 409 with a specific message. The exact `where` clauses are in decision 24.
9. `DELETE /assets/:id` (soft delete) refuses with 409 when the asset has an open checkout (exists from Sprint 1; keep the test).

### Overdue job and email (US10)
10. **(rule) One definition of overdue:** `overdueWhere(now)` is a one-line wrapper: `statusWhere("overdue", now)` from Sprint 2 (`returnedDate: null` and `dueDate < now`, strict). The job, the checkout list filter and the Sprint 4 dashboard all use it. No second copy anywhere. A test proves the job and the list filter select the same rows.
11. **(rule) `runOverdueCheck` takes its inputs and reads no env.** Signature: `runOverdueCheck(options?: { now?: Date; sendEmail?: SendEmailFn | null; batchSize?: number })`. `sendEmail: null` (or omitted) means email is disabled. `batchSize` defaults to 100 and exists for tests. The scheduler passes the real function only when `EMAIL_ENABLED=true`. Tests pass a fixed `now` and a fake `sendEmail`. No fake timers and no module mocking. The 5-failure and 200-email constants stay in code.
12. **(rule) Repeat window uses PKT calendar days, not 72 hours.** `cutoff = startOfPktDay(now) - (OVERDUE_REPEAT_DAYS - 1) days`. A checkout is due for a reminder when `overdueNotifiedAt` is null or `< cutoff`. The same `cutoff` is used for the in-app dedupe. (A strict 72-hour rule would slip a day because the job runs a few seconds after the previous run's time.) PKT has no daylight saving, so a day is always 24 hours.
13. **(rule) Email never breaks the job.** `sendOverdueEmail` returns `{ ok: true }` or `{ ok: false, reason }` and never throws. Each checkout is in its own try/catch, and the cron callback has a last-resort try/catch.
14. **(rule) `overdueNotifiedAt` is written only after email success, or when email is disabled.** A failed email is retried at the next run. The in-app notification is not duplicated on retry because it is deduped by the same window.
15. **(rule) Circuit breaker and cap.** After 5 consecutive email failures in one run, stop sending for the rest of that run. At most 200 emails per run (reminders and summaries together). Both are constants in code.
16. **(rule) The "notified" write is conditional:** `updateMany({ where: { id: { in: ids }, ...overdueWhere(now) }, data: { overdueNotifiedAt: now } })`. If an admin extends or the borrower returns the asset while the job is sending, the write does nothing.
17. **Fixed email subject:** `AssetBox: equipment overdue (<assetTag>)`. Only the system-generated tag is in the subject (no header injection).
18. **One instance assumed.** An `isRunning` guard prevents overlap inside one process. Two instances could double-send; documented, not solved (free tier = one instance).

### Notifications (US15) and extend (US17)
19. **(rule) A user sees only their own notifications, including admins.** Another user's id gives 404 (not 403), so existence is not revealed. Notification routes are open to **all** logged-in roles.
20. **The bell links to a `/notifications` page** (no dropdown). Unread count comes from `meta.unreadCount`.
21. **No "mark all as read" and no notification cleanup this sprint.** At most one notification per overdue checkout per repeat window keeps the table small. Future work.
22. **Notification text is built on the server as plain text** and rendered as text in React.
23. **(rule) Extend rules:** admin only; open checkouts only (returned gives 409); the new date is a real calendar date, today or later in PKT, later than the current due date, at most 365 PKT days after the checkout's PKT day; it resets `overdueNotifiedAt` to null. The write is optimistic (decision 25).

### Added after the review
24. **(rule) Exact `where` clauses for asset changes (stops a status/condition race).**
    - Status change `UNDER_REPAIR` to `AVAILABLE`: `where { id, isDeleted: false, status: "UNDER_REPAIR", condition: { in: ["GOOD","FAIR"] } }`. Without the condition in the `where`, a status change could win after another admin recorded `DAMAGED` and leave an `AVAILABLE` asset with a bad condition.
    - Every other status change: `where { id, isDeleted: false, status: <expected current status> }`.
    - Condition update: `where { id, isDeleted: false, status: { in: ["AVAILABLE","UNDER_REPAIR"] } }`, and `data` sets the condition and, for a bad condition, `status: "UNDER_REPAIR"` in the same statement. The `ConditionLog` is created in the same transaction only when `count === 1`.
    - Invariant to test: an asset is never `AVAILABLE` with condition `DAMAGED` or `NEEDS_REPAIR`.
25. **(rule) Extend is optimistic.** Read the checkout, validate against the due date just read, then `updateMany({ where: { id, returnedDate: null, dueDate: <value just read> }, data: { dueDate: new, overdueNotifiedAt: null } })`. `count 0`: re-read once. Missing gives 404, returned gives 409 "already returned", otherwise 409 "checkout changed, please reload". Two admins can never shorten each other's extension. One log line: admin id, checkout id, old and new date (no names, no emails).
26. **(rule) SMTP credentials never travel in plain text.** `secure: true` only for port 465; for every other port `requireTLS: true` (confirm the option name in the nodemailer types). The transport is created once, lazily, and closed on shutdown.
27. **(rule) Email content rules.** Recipients come only from the database. The link in every email is exactly `${CLIENT_URL}/notifications` (no ids, no user data; both roles have that page). The summary email shows tag, asset name, borrower name and due date, never anyone's email address.
28. **`daysOverdue` is in both the admin and the employee checkout responses.** It is a whole-PKT-day difference (`pktDayDiff`), 0 if not overdue, minimum 1 when overdue, computed and never stored. The Sprint 2 exact-key test for the employee response is updated deliberately in the same commit.
29. **The bell reuses the notifications endpoint.** It calls `GET /notifications?unread=true&pageSize=1` and reads `meta.total`. When `unread=true`, the server sets `meta.unreadCount = total` without a second count query. No new route.
30. **Email delivery is at least once.** If an email is sent but the process dies (for example a redeploy) before `overdueNotifiedAt` is written, the next run sends it again. A duplicate reminder is better than a lost one. Recorded as a known limitation. Shutdown does not wait for a running job beyond the existing 10-second forced exit.
31. **Known limitations to record:** the original due date is lost after an extension and the borrower is not told (an audit log is out of scope); the job is single instance.

---

## 4. Environment variables

Add to the Zod env schema (validated at startup) and to `server/.env.example` with placeholders only. The parser is a function `parseEnv(source)`, so tests can check failures without spawning processes.

| Variable | Rule | Default |
|---|---|---|
| `EMAIL_ENABLED` | `"true"` or `"false"` | `false` |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | non-empty, required **only** when `EMAIL_ENABLED=true` | none |
| `SMTP_PORT` | integer 1 to 65535, required only when enabled | none |
| `EMAIL_FROM` | must be an email address, required only when enabled | none |
| `OVERDUE_CRON` | valid cron expression (`cron.validate`) | `0 9 * * *` |
| `OVERDUE_REPEAT_DAYS` | integer 1 to 30 | `3` |
| `RUN_OVERDUE_ON_STARTUP` | `"true"` or `"false"` | `false` |

If earlier config uses other names, keep the existing names.

Rules:
- **Never `z.coerce.boolean()`** (`"false"` becomes `true`). Use `z.enum(["true","false"]).default("false").transform(v => v === "true")`.
- Connection, greeting and socket timeouts about 10 s so a dead SMTP server cannot hang the job. Confirm the option names in the nodemailer types.
- SMTP credentials only in `server/.env`. Run `git ls-files | grep -E "\.env"` before every commit; only `.env.example` files may appear.

---

## 5. Job design (`runOverdueCheck`)

```
if isRunning: return { skipped: true }
isRunning = true
try:
  cutoff = startOfPktDay(now) - (OVERDUE_REPEAT_DAYS - 1) days
  lastId = 0
  loop:
    batch = SELECT id, dueDate, user(email, name), asset(name, assetTag)
            FROM checkouts
            WHERE overdueWhere(now)
              AND user.isActive
              AND (overdueNotifiedAt IS NULL OR overdueNotifiedAt < cutoff)
              AND id > lastId
            ORDER BY id LIMIT batchSize        // select only what we need
    if batch empty: break
    lastId = last id in batch

    already = notifications WHERE type=OVERDUE AND checkoutId IN batchIds AND createdAt >= cutoff
    createMany OVERDUE notifications for rows not in `already`      // no N+1

    if sendEmail is null: markNotified(all batch ids)               // one updateMany
    else for each row, one after another (never Promise.all):
        if circuit open or emailsSent >= 200: skippedByLimit++; continue
        result = sendEmail(row)                                     // never throws
        if ok: emailsSent++; markNotified([row.id]) else count failure

  adminSummary(now)         // respects the same breaker and the 200 cap
  log one line: found, inAppCreated, emailed, emailFailed, skippedByLimit, elapsedMs
finally:
  isRunning = false
```

**Admin summary (once per admin per PKT day):**
- Only if at least 1 open overdue checkout exists (count all with `overdueWhere`, not only rows due a reminder).
- For each active admin, skip if an `OVERDUE_SUMMARY` notification already exists with `createdAt >= startOfPktDay(now)` (one `findMany`, one `createMany`). Message: `N overdue checkouts need attention.` Counts only.
- Summary email (first thing to drop): at most 50 rows by `dueDate` ascending (tag, asset name, borrower name, due date), then "and K more". It counts toward the 200-email cap and is skipped when the breaker is open. Its failure is logged and ignored.

**Scheduler (`startScheduler()`):**
- Called only from `server.ts`, never `app.ts`, so tests never start cron.
- `sendEmail = env.EMAIL_ENABLED ? sendOverdueEmail : null`.
- `cron.schedule(OVERDUE_CRON, runSafely, { timezone: "Asia/Karachi" })`.
- If `RUN_OVERDUE_ON_STARTUP=true`, `void runSafely()` after the server is listening (does not block startup).
- On SIGTERM and SIGINT: stop the task and close the mail transport.
- `runSafely` = `try { await runOverdueCheck(...) } catch (e) { log message only }`.

**Logging:** use the shared `logger` (ESLint `no-console` is active). Never log email addresses, SMTP credentials or whole error objects. Log checkout ids, counts, error `code` and `message`.

**Email content:** plain-text part plus HTML part. Every value in the HTML (user name, asset name, tag) goes through `escapeHtml`. Dates are formatted in PKT. The link is exactly `${CLIENT_URL}/notifications`.

**Notification message:** `Equipment overdue: <assetName> (<assetTag>) was due on <date PKT>.`

**Dates helpers (add to `utils/dates.ts`, all take `now`):** `startOfPktDay(now)` (the UTC instant of 00:00 PKT of that PKT day: add 5 h, floor to the day, subtract 5 h) and `pktDayDiff(a, b)` (whole PKT calendar days between two instants). `todayPKT` and the strict parsers already exist from Sprint 2.

---

## 6. API contract (new or changed)

**`POST /api/assets/:id/condition`** (admin): decisions 1 to 3, 24. 201 with `{ log, asset: { id, condition, status } }`. 400 validation, 404 missing or deleted, 409 asset checked out or retired.

**`GET /api/assets/:id/condition-logs`** (admin): decision 4.

**`PATCH /api/assets/:id/status`** (admin): body `z.strictObject({ status })` with the three allowed targets. 200 with `{ id, status, condition }`. Errors per decisions 5 to 8 and 24.

**`GET /api/assets/:id`** (admin response only): add `allowedStatuses: AssetStatus[]` from `canChangeStatus`. Employees never get it.

**`GET /api/notifications`** (any logged-in user, own only)
- Query: `page`, `pageSize` (1 to 50, default 10), `unread=true` optional. Strict Zod, `res.locals.validated`, unknown or repeated keys 400.
- Order `createdAt desc, id desc`. Item: `{ id, type, message, checkoutId, isRead, createdAt }`.
- `meta`: `{ page, pageSize, total, totalPages, unreadCount }`. With `unread=true`, `unreadCount = total` (decision 29). `findMany` and `count` run in `Promise.all`.

**`PATCH /api/notifications/:id/read`**: id 1 to 2147483647; `updateMany` scoped to the caller, count 0 gives 404; idempotent (already read still 200).

**`PATCH /api/checkouts/:id/extend`** (admin): body `z.strictObject({ dueDate: "YYYY-MM-DD" })`; real calendar date (2027-02-30 gives 400); decisions 23 and 25 with `assertDueDateInRange(dueDate, baseDay = checkout PKT day, now)` from Sprint 2. Server builds 23:59:59 PKT stored as UTC. 200 updated checkout; 400 rule violation; 404 unknown; 409 already returned or changed.

**Checkout list and detail:** add `daysOverdue` (decision 28) to both the admin and the employee response.

**Route matrix:** the file exists from Sprint 1. Add each endpoint **on the day it is written**. The notification routes are listed as allowed for all roles (a test proves an employee gets 200 there); the others are admin only.

---

## 7. Day-by-day plan

### Day 1, Mon Jan 11: Planning, US8, US9 rules
- [ ] Sprint 2 review: write down velocity, apply the capacity rule. Carry-over (max half a day)
- [ ] `startOfPktDay` and `pktDayDiff` in `utils/dates.ts` with unit tests (boundary `18:59:59Z` vs `19:00:00Z`)
- [ ] `canChangeStatus` pure function with a table-driven unit test (all 16 from/to pairs, plus the condition gate)
- [ ] `POST /assets/:id/condition` (decision 24 `where`) and `GET /assets/:id/condition-logs`, tests group C (section 8)
- [ ] Verify (tests only, code exists): `PUT /assets/:id` rejects status or condition with 400
- [ ] Route-matrix entries for both routes

### Day 2, Tue Jan 12: US9 endpoint, US8 and US9 UI
- [ ] `PATCH /assets/:id/status` with conditional updates (decision 24) and tests group S, including **Race A, B and C**. Run each race test 3 times locally; assert on the final DB state
- [ ] Verify `DELETE /assets/:id` refuses while an open checkout exists
- [ ] `allowedStatuses` in the admin asset detail (absent for employees)
- [ ] Route-matrix entries
- [ ] UI (admin asset detail): "Record condition" form (notes field appears and is required for bad conditions), condition history list with pagination, status dropdown showing only `allowedStatuses`, server errors shown, buttons disabled while pending, `retry: false`. After a 409, refresh the asset query
- **Checkpoint 1:** US8 and US9 done and tested, including Race C. If the UI is behind, the history list and the status dropdown UI move to Day 3 morning.

### Day 3, Wed Jan 13: US10 job core
- [ ] `parseEnv(source)` with the section 4 additions and `.env.example`. Tests group J-env (section 8)
- [ ] `overdueWhere(now)` as the one-line wrapper over `statusWhere`; test that the job and the list filter select the same rows
- [ ] `runOverdueCheck` with the new signature: batch query with cursor, in-app creation with batch dedupe, conditional `markNotified`, `isRunning` guard
- [ ] `startScheduler()` (timezone, startup run, shutdown). Check the node-cron option names in its types
- [ ] `daysOverdue` in both checkout responses; update the Sprint 2 exact-key test in the same commit; a red "Overdue, N days" badge in the checkouts list
- [ ] Job tests J1 to J8 (section 8)

### Day 4, Thu Jan 14: US10 email
- [ ] `sendOverdueEmail` (lazy transport with timeouts and `requireTLS`, never throws), text and HTML templates, `escapeHtml`, fixed subject, fixed link
- [ ] Wire into the job: success marks notified, failure does not, `null` marks notified. Circuit breaker and 200 cap
- [ ] Job tests J9 to J16, including a transport pointed at a closed port (must return `{ ok: false }` quickly, not hang)
- [ ] Manual Mailtrap test (section 9)
- **Checkpoint 2:** US10 verified with a real SMTP inbox; failure path verified by breaking the SMTP password. If this is not done by the end of Day 4, apply section 13.

### Day 5, Fri Jan 15: Admin summary, US15 API, US17 API
- [ ] Admin summary in-app, then the email part only if on schedule. Tests J17 to J19
- [ ] `GET /notifications` and `PATCH /notifications/:id/read` with tests group N
- [ ] `PATCH /checkouts/:id/extend` (optimistic) with tests group E
- [ ] Route-matrix entries for the three routes

### Day 6, Sat Jan 16: US15 UI, US17 UI, performance
- [ ] The route guard lets **all roles** open `/notifications`. The employee menu shows Assets and the bell only
- [ ] Bell in the header linking to `/notifications`: unread badge ("9+" above 9), `aria-label="Notifications, N unread"`, calls `GET /notifications?unread=true&pageSize=1` (decision 29). Polling every 60 s only while the tab is visible, only after the session bootstrap has finished, only while logged in; it stops on 401; `retry: false` on 4xx
- [ ] `/notifications` page: list, unread styling, mark as read on click (it does **not** navigate to a checkout), pagination, loading, empty and error states. Plain text only (no `dangerouslySetInnerHTML`)
- [ ] Extend UI (admin checkouts list) with `lib/dates.ts`: `min` = the later of today (PKT) and the day after the current due date, `max` = checkout PKT day + 365. The server stays the authority. Disable while pending, show server errors (a 409 refreshes the list), invalidate checkout and dashboard queries
- [ ] Performance block (section 10), **timebox 2 hours**

### Day 7, Sun Jan 17: Hardening and retro
- [ ] Both folders: lint, typecheck, test, build, `npm audit` shows 0 vulnerabilities
- [ ] Run the server suite with `TZ=UTC npm test` and `TZ=America/Los_Angeles npm test`. Both must pass
- [ ] Route matrix covers every route added this sprint
- [ ] Secret scan. Search code and test output for SMTP credentials
- [ ] Responsive check of the new forms, bell and notifications page on a narrow screen (about 375 px)
- [ ] Update `docs/versions.md` ("Not proven yet" items proven in this sprint) and `CLAUDE.md` for the rules marked (rule)
- [ ] Demo script for the mentor (section 9). Retro (section 15)
- **Checkpoint 3:** all done stories meet the Definition of Done. Submit Module 3 with margin.

---

## 8. Test list (Vitest, test database)

**Condition logs (US8), group C**
- C1. Admin records GOOD: condition changes, one log (`checkoutId` null, correct `recordedById`), status unchanged (also on an `UNDER_REPAIR` asset: stays `UNDER_REPAIR`).
- C2. DAMAGED or NEEDS_REPAIR without notes gives 400; with notes the asset becomes `UNDER_REPAIR` (from `AVAILABLE` and from `UNDER_REPAIR`).
- C3. Notes over 500 chars gives 400; blank notes become null; extra field gives 400; NUL or control character gives 400.
- C4. `CHECKED_OUT` or `RETIRED` asset gives 409 and writes no log; deleted or unknown id gives 404; id 0 and 2147483648 give 400.
- C5. Employee 403, no token 401, `mustChangePassword` user 403 `PASSWORD_CHANGE_REQUIRED`.
- C6. Log list: newest first, pagination limits (pageSize 51 gives 400), unknown query key 400, no emails in `recordedBy`, employee 403, deleted asset 404, `RETIRED` asset readable by admin.

**Status rules (US9), group S**
- S1. Table-driven: every from/to pair returns the result in the transition table, and a refused change leaves the asset unchanged.
- S2. `UNDER_REPAIR` to `AVAILABLE` with condition DAMAGED gives 409; after recording GOOD it succeeds.
- S3. Target `CHECKED_OUT` or `FOO` gives 400. Extra body fields give 400.
- S4. `PUT /assets/:id` with `status` or `condition` gives 400 and changes nothing.
- S5. `DELETE` of an asset with an open checkout gives 409.
- S6. **Race A:** simultaneous check-out and `PATCH status UNDER_REPAIR` on an `AVAILABLE` asset, 10 rounds: the final state is always either (`UNDER_REPAIR`, no open checkout) or (`CHECKED_OUT`, exactly one open checkout), never a mix.
- S7. **Race B:** simultaneous check-out and `POST condition DAMAGED`, 10 rounds: same invariant (the asset ends `UNDER_REPAIR` or `CHECKED_OUT`).
- S8. **Race C:** simultaneous `PATCH status AVAILABLE` and `POST condition DAMAGED` on an `UNDER_REPAIR` asset with condition GOOD, 10 rounds: every response is 200 or 409 (never 500), and the asset is **never `AVAILABLE` with a bad condition**.
- S9. `allowedStatuses` matches the table and is absent for employees.

**Job (US10), group J**
- J-env. `parseEnv`: `"false"` is false; `OVERDUE_REPEAT_DAYS` 0, 31, "abc" fail; `OVERDUE_CRON` invalid fails; with `EMAIL_ENABLED=true` missing SMTP vars, `SMTP_PORT=abc` or `99999`, or an `EMAIL_FROM` that is not an email fail; the same bad SMTP values are accepted when email is disabled.
- J1. Overdue open checkout gives an in-app notification, an email (fake) and `overdueNotifiedAt` set.
- J2. Returned checkout is never notified. Borrower with `isActive=false` is skipped.
- J3. Repeat window (default 3 days): a second run the same day sends nothing and creates nothing; day+1 and day+2 do nothing; day+3 at 09:00:00 notifies again. With `OVERDUE_REPEAT_DAYS=1`, a run the next day notifies.
- J4. `sendEmail: null`: no email calls, timestamp set, in-app created.
- J5. Concurrent runs: the second returns `skipped`.
- J6. 250 overdue rows with `batchSize` 20: each processed exactly once.
- J7. Boundary: due 23:59:59 PKT, `now` at 23:59:59.000 is not overdue, one second later is, and `daysOverdue` is 1 at Jan 6 00:00:00 PKT for a checkout due Jan 5 (0 one second earlier).
- J8. The job and `GET /checkouts?status=overdue` select exactly the same rows.
- J9. Email `{ ok: false }`: in-app exists, `overdueNotifiedAt` stays null; the next-day run retries the email and creates no second in-app notification; success then sets the timestamp.
- J10. `sendEmail` throws: the job completes and the other checkouts are processed.
- J11. 5 consecutive failures: no more attempts in that run, job ends normally. With 201 or more due rows: only 200 emails, the rest are picked up by the next run.
- J12. Extend during sending (the fake `sendEmail` extends the checkout before returning ok): `overdueNotifiedAt` stays null.
- J13. Return during sending (the fake `sendEmail` returns the checkout before answering ok): `overdueNotifiedAt` stays null.
- J14. HTML escaping with an asset named `<script>alert(1)</script>`; the subject contains only the tag; the link is exactly `${CLIENT_URL}/notifications`.
- J15. The real transport pointed at a closed port returns `{ ok: false }` quickly (does not hang).
- J16. A crash in one row (fake throws a non-Error) does not stop the run or the scheduler wrapper.
- J17. Admin summary: once per admin per PKT day, none for 0 overdue, none for a deactivated admin; a second run the same day creates none.
- J18. Summary email lists 50 plus "and K more" for 60 rows and shows no email addresses.
- J19. With the breaker open the summary email is not attempted; summary emails count toward the 200 cap.

**Notifications (US15), group N**
- N1. Own only; `unread` filter; `meta.unreadCount` (and `unread=true` gives `unreadCount = total`); ordering; pageSize 51 gives 400; unknown or repeated key 400.
- N2. Another user's id gives 404 (also for an admin); nonexistent 404; id 0 and 2147483648 give 400; marking twice gives 200 both times.
- N3. No token 401; `mustChangePassword` user 403; an employee gets 200 on both routes (route matrix).

**Extend (US17), group E**
- E1. Admin 200 and the new due date is 23:59:59 PKT; employee 403; no token 401; returned checkout 409; unknown id 404.
- E2. Date equal to or before the current due date (also the same PKT day as the current due date), in the past, more than 365 PKT days after the checkout day, impossible date, wrong format, extra field: all 400.
- E3. Extending an overdue checkout to the future removes it from `status=overdue` and sets `overdueNotifiedAt` to null.
- E4. **Two simultaneous extends** to different dates: no 500, at least one 200, and the final due date is never earlier than any date that got a 200 response.
- E5. **Extend vs return** simultaneously: one wins, the other gets 409, and the checkout is never both returned and extended.

---

## 9. Manual checks (Mailtrap and demo)

1. Put Mailtrap SMTP values in `server/.env` (never paste them in chat or commit them); set `EMAIL_ENABLED=true` and `RUN_OVERDUE_ON_STARTUP=true`.
2. The API refuses past due dates, so make a checkout overdue directly:
   `psql -p 5434 -U postgres -d assetbox -c "UPDATE \"Checkout\" SET \"dueDate\" = now() - interval '2 days', \"overdueNotifiedAt\" = NULL WHERE id = <ID>;"`
3. Restart the server. Expect one Mailtrap email, one bell notification for the borrower, one summary per admin.
4. Restart again. Expect nothing new.
5. Break the SMTP password, reset `overdueNotifiedAt` to NULL, restart. Expect a logged failure, the server still running, no timestamp written.
6. Extend the due date from the UI. Expect the checkout to leave the overdue list.
7. Record a DAMAGED condition on an available asset. Expect it to become `UNDER_REPAIR` and appear in the history; try to check it out and expect a refusal.
8. Log in as an employee: the bell works, `/notifications` opens, `/users` redirects to the asset list.

Free Mailtrap inboxes have message limits. Do not run the performance test with email enabled.

---

## 10. Performance checks (timebox 2 hours, on the `assetbox_perf` database only)

- Extend `scripts/seed-perf.ts` with a flag `--open-overdue N`: it creates N more open overdue checkouts on `AVAILABLE` perf assets (deterministic, and sets those assets `CHECKED_OUT`). Run it once with N about 1,000. To redo, recreate `assetbox_perf`.
- Add `scripts/run-overdue.ts` (dev only): parses `DATABASE_URL` with `new URL`, calls `assertSafeSeedTarget`, **requires the database name `assetbox_perf`**, runs `runOverdueCheck({ sendEmail: null })` and prints the counts and elapsed time. This is safer than starting the server against the perf database. The shell variable wins over `.env` because dotenv does not override existing variables.
- Record the dataset size beside the time. Target: under about 10 s. If slower, run `EXPLAIN (ANALYZE, BUFFERS)` on the batch query (it should use `[returnedDate, dueDate]`) and on the dedupe query.
- Queries per batch are constant (batch select, one dedupe select, one `createMany`, one `updateMany`), independent of row count.
- `GET /notifications` with 5,000 notifications for one user (fill with one `psql` `INSERT ... SELECT generate_series`): response time and `EXPLAIN` (expect `[userId, isRead, createdAt]`).
- `GET /assets/:id/condition-logs` with 1,000 logs for one asset (same method): response time and `EXPLAIN` (expect `[assetId, createdAt]`).
- Memory: the job never holds more than `batchSize` rows at a time.
- Check the polling load once: 60 s polling is 15 requests per user per 15 minutes; 20 users are 300 of the 1,000 allowed per IP. If that looks tight, change the interval to 120 s.

| Measurement | Dataset | Result |
|---|---|---|
| `run-overdue` elapsed | | |
| `GET /notifications` (5,000 rows) | | |
| `GET /assets/:id/condition-logs` (1,000 rows) | | |

---

## 11. Security and edge-case checklist

- [ ] Every new endpoint has `authenticate` and `requirePasswordChanged`; admin-only ones have `requireRole`.
- [ ] Notifications are scoped by `userId` inside the query (IDOR gives 404).
- [ ] Asset state changes are conditional updates (decision 24); no read-then-write on status or condition.
- [ ] Extend is optimistic (decision 25).
- [ ] `PUT /assets/:id` cannot change status or condition.
- [ ] Condition logs never expose emails; employees cannot read them.
- [ ] No user input reaches the email subject; HTML values are escaped; the link is exactly `${CLIENT_URL}/notifications`; recipients come only from the database.
- [ ] SMTP uses TLS (`secure` for 465, `requireTLS` otherwise); credentials only in `.env`, never logged. Logs hold no emails or raw error objects.
- [ ] Notification messages are plain text in React.
- [ ] Boolean env parsing correct. Cron never starts in tests.
- [ ] A crash inside the job cannot kill the server.
- [ ] No unbounded loops: batch 100, email cap 200, circuit breaker 5.
- [ ] New errors use the standard envelope and codes, no stack traces.

---

## 12. Definition of Done (each story)

- Acceptance criteria met and demonstrated.
- Tests written and passing; lint, typecheck and build pass in `server/` and `client/`.
- `npm audit` shows 0 vulnerabilities (no exceptions).
- No new packages. No `npm audit fix`, `--force`, `npm update`.
- No secrets committed (secret scan clean); no secret in any log or test output.
- Every new list has pagination, a stable order and strict query keys.
- Loading, empty and error states exist in the UI; no inline `style` attributes (the CSP forbids them).
- Docs updated if a rule changed.
- Pull request merged to `main` with a clear commit message; issue moved to Done.

---

## 13. Scope guard (drop in this order if behind)

1. Admin summary **email** (keep the in-app summary).
2. Shrink the performance block to measuring only (no `EXPLAIN` unless something is slower than 500 ms).
3. Bell polling (keep an unread badge that loads with the page).
4. US17 UI (keep the API and its tests).
5. US17 completely (move to Sprint 4 "if time").
6. US8 history list UI (keep the API and tests).
7. US15 UI (keep the API).

Never drop: the US9 transition table and **Races A, B and C**, US10 core (reminder email, failure handling, repeat window, conditional writes), `overdueWhere`, the extend race tests if US17 ships, and every item in section 11.

---

## 14. Not proven yet (verify this sprint, record in `docs/versions.md`)

- `node-cron` 4 option names (`timezone`), `cron.validate`, how to stop a task.
- `nodemailer` 11 option names (timeouts, `secure`, `requireTLS`).
- Mailtrap limits on your account, and that STARTTLS works on the chosen port.
- **Outbound SMTP from the free API host.** Some free hosts block the usual SMTP ports. This is checked on **Sprint 4 Day 1** (first deploy), with Mailtrap port 2525 as the fallback. Nothing changes in Sprint 3 code.
- Free-host sleep: the startup run covers a missed cron (verify in Sprint 4 deployment).

---

## 15. Carried into Sprint 4, and retro

**Sprint 4 inputs:**
- `GET /dashboard/stats` reuses `overdueWhere` (which is `statusWhere("overdue", now)`); do not write a second definition.
- Employee "My checkouts" (US14) keeps scoping inside the DB query and already receives `daysOverdue`.
- Deployment sets the section 4 variables, verifies the startup run on a sleeping host, and **checks outbound SMTP on Day 1**.
- "Filters kept in the URL" is needed by Sprint 4 Day 3.
- Future work: mark all as read, notification cleanup, two-instance-safe job (DB lock), keeping the original due date after an extension.

**Retro questions (Day 7):**
1. Was velocity close to 21? What took longer than estimated, especially US10?
2. Which race or edge case found a real bug (transition table, Race C, repeat window, extend)?
3. Did the performance numbers meet the target?
4. What should change in Sprint 4 planning?

---

## Daily log
| Day | Done | Blocked / learned | Plan for tomorrow |
|---|---|---|---|
| Mon Jan 11 | | | |
| Tue Jan 12 | | | |
| Wed Jan 13 | | | |
| Thu Jan 14 | | | |
| Fri Jan 15 | | | |
| Sat Jan 16 | | | |
| Sun Jan 17 | | | |

## Retrospective (fill on Jan 17)
- Points completed: ___ / 21
- Went well:
- Slowed me down:
- Change for Sprint 4:
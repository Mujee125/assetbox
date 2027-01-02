# Sprint Log

One entry per day, 5 lines at most. Write it at the end of the day.
Velocity = points of stories that are fully Done (all acceptance criteria met, tests green).
A story that is 90% done counts as 0.

## Capacity rule (from the backlog)
- Velocity 18 or more: plan the next sprint as written.
- Velocity 14 to 17: use the reduced plan in the next sprint file.
- Velocity below 14: tell the mentor.

## Entry template
**Day N, date**
- Done:
- Next:
- Blocked / risk:
- `npm audit` (server / client):
- Slip list items used:

---

## Sprint 1 (Dec 28 to Jan 3), planned 20 points

**Start:** `npm audit` server 0 / client 0, `main` green: yes

**Day 1, Mon Dec 28**
- Done: TS1 server foundation merged (PR 6): env validation, AppError, logger, error handler, validate, createApp, graceful shutdown, PKT date helpers, DB safety guards, strict schemas, client ESLint security rules (proven). Server 198 tests, client lint, typecheck and build green.
- Next: Day 2 on feat/ts1-database: Prisma schema, first migration with raw SQL, seed, Vitest globalSetup, DB tests, ER diagram. TS1 (issue 1) stays open until then.
- Blocked / risk: none blocked. Deviation: the first 9 code commits went straight to main before feat/ts1-foundation existed (found on Day 1, recorded on issue 1, rest went through PR 6). client/public/favicon.svg kept on purpose (used by index.html, replaced in Sprint 4). Day 2 risk: the migrate dev proof of the Prisma overrides.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Day 2, Tue Dec 29**
- Done: TS1 finished and closed (4 points, PR 7, merge e84007c): Prisma schema, 2 migrations with raw SQL, idempotent seed, test database setup with guard, 14 database rule tests, ER diagram, database closed on shutdown. Checkpoint 1 met: 212 server tests, lint, typecheck, build green. migrate dev ran with the effect and deepmerge-ts overrides and showed no drift, so the overrides are proven.
- Next: Day 3 on feat/us1-auth-api: auth API, authenticate / requirePasswordChanged / requireRole, route matrix test, login timing at BCRYPT_ROUNDS=12.
- Blocked / risk: none blocked. Deviations: RESTRICT gave a Prisma error with no code (not P2003), so a second migration set all 8 foreign keys to NO ACTION; category seed uses find-then-create (uniqueness is a raw index). package.json#prisma deprecation warning accepted.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Day 3, Wed Dec 30**
- Done: US1 API half merged (PR 8, merge dc5e370): POST /auth/login, GET /auth/me, POST /auth/change-password, authenticate / requirePasswordChanged / requireRole, login and change-password limiters, route matrix test, request logger now logs the user id. Checkpoint 2 met: 407 server tests green. Login at BCRYPT_ROUNDS=12 takes 0.28 to 0.31 s, same for right password, wrong password and unknown email. US1 stays In Progress until the UI (Day 4).
- Next: Day 4: auth UI on feat/us1-auth-ui (login page, bootstrap, token module, protected routes), then categories API on feat/us13-categories.
- Blocked / risk: none blocked. Deviation: sprint-1.md said PATCH for change-password, backlog and CLAUDE.md say POST, so the doc was fixed (9faee84). Known limitation: an old token issued in the same second as a password change still passes.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Day 4, Thu Dec 31**
- Done: US1 UI merged (PR 10): token module, Axios instance, AuthProvider with bootstrap, protected and role routes, multi-tab sync, login and change-password pages. Test flake fix merged (PR 9). create-admin script built early (PR 11, planned Day 7), so US1 is Done. US13 categories API and admin page merged (PR 12), no slip to Day 6. Sprint 1 stands at 12 of 20 points (TS1, US1, US13). On main: server 518 tests, client 83 tests, all green.
- Next: Day 5: US2 asset API on feat/us2-assets-api (card is In Progress).
- Blocked / risk: none blocked. Notes: the flaky tests were fixed by setting passwordChangedAt 60 s in the past in test files; the cause (database default vs Node clock) is a hypothesis, not measured, and why it only failed with the dev API running is unexplained. An unexplained local git pull fast-forward was recorded in PR 10. Day 7 is lighter because create-admin is done.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Day 5, Fri Jan 1**
- Done: US2 API half merged (PR 13, merge d1b9997): POST, GET /:id, PUT and DELETE /api/assets with tag AB-0001 made in the same transaction as the first ConditionLog, employee field set, conditional update and soft delete. 176 new asset tests, also green under TZ=UTC and TZ=America/Los_Angeles. Checkpoint 3 met: on main server 722 tests, client 83. US2 stays In Progress until the UI (Day 6).
- Next: Day 6: asset UI on feat/us2-assets-ui, then GET /assets with search and filters on feat/us3-search.
- Blocked / risk: none blocked. Sprint 2 dependency: checkout must change the status with a conditional write, or the checkout versus delete race stays open. Two 409 mappings (category deleted during save, delete "changed at the same time") are tested with spies, not real races. Undocumented decisions are listed in PR 13.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Day 6, Sat Jan 2**
- Done: US2 UI merged (PR 14, merge 1b09f8d, closed #4): asset create/edit form, detail page, delete dialog, condition log notes, role-based views. US3 API merged (PR 15, merge 22783e5): GET /api/assets with search, filters, pagination, role-scoped queries, 73 new tests. US3 UI merged (PR 16, merge b614f46, closed #5): AssetListPage with debounced search (300 ms), filters, pagination, keepPreviousData, responsive table/cards, 31 new tests. Manual UI checklist verified (12/12 passed), responsive pass at ~375 px passed. Sprint 1 stands at all 20 of 20 points Done (#1–#5 closed). On main: server 795 tests, client 211 tests, all green.
- Next: Day 7: Hardening, full test suites under TZ=America/Los_Angeles and TZ=UTC, secret scan check, update docs/versions.md and README, Sprint 1 retro and velocity recording, Sprint 2 capacity decision and preparation.
- Blocked / risk: none blocked. Notes: single unexplained 401 seen once during API probe on deleted asset detail (not reproduced); Vite client chunk size warning noted for code-splitting in Sprint 4; URL query parameter persistence deferred to US12 as planned.
- `npm audit` (server / client): 0 / 0
- Slip list items used: none

**Sprint 1 end**
- Points done: __ of 20
- Velocity: __
- Audit at end: server __ / client __
- Decision for Sprint 2: as written / reduced / tell mentor
- Retro: what slowed me down, what helped, one thing to change

---

## Sprint 2 (Jan 4 to Jan 10), planned 21 points
(copy the Sprint 1 block when the sprint starts)

## Sprint 3 (Jan 11 to Jan 17), planned 21 points

## Sprint 4 (Jan 18 to Jan 24), planned 20 points
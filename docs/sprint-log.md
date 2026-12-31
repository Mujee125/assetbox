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
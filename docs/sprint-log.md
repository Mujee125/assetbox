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
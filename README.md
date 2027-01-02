# AssetBox

Office Equipment and Check-Out Tracker (FSD-15). An admin keeps an inventory of office equipment. Employees can look up assets.

This README covers Sprint 1. It grows with each sprint.

## What works now (Sprint 1)
- Login, forced password change, and two roles (ADMIN, EMPLOYEE)
- Categories (admin)
- Assets: create, view, edit and delete (admin), with generated tags (AB-0001)
- Asset list with search, filters and pagination. Employees see no serial numbers and no retired assets.

Not built yet: checkouts, returns, overdue alerts, dashboard and deployment.

## Requirements
- Node.js 24 (see `.nvmrc`)
- PostgreSQL (developed on 19, port 5434)

Exact package versions are in `docs/versions.md`.

## Setup
Create two empty databases: `assetbox` and `assetbox_test`.

```bash
cd server
npm ci
cp .env.example .env              # set DATABASE_URL and JWT_SECRET (32+ random characters)
cp .env.test.example .env.test    # set the password
npx --no-install prisma generate
npx --no-install prisma migrate deploy
npx --no-install prisma db seed   # local development only

cd ../client
npm ci
cp .env.example .env
```

The seed creates `admin@assetbox.local`, `employee@assetbox.local` and five categories. The development passwords are in `server/prisma/seed.ts`. Never use them outside your own machine.

To create another admin (interactive, the password is not shown):

```bash
cd server
npm run create-admin
```

## Run
Use two terminals.

```bash
cd server && npm run dev    # API on http://localhost:4000
cd client && npm run dev    # app on http://localhost:5173
```

## Check
Run in both `server/` and `client/`. Stop the API dev server before the server tests.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm audit
```

Server tests only run against a local database whose name ends with `_test`.

## API notes
- `PUT /api/assets/:id` accepts a partial update.

## Known limitations
- List filters are not kept in the URL yet.
- Two people editing the same field: the last save wins.
- A token issued in the same second as a password change still passes.

## Documents
`docs/` has the backlog, sprint plans, versions, ER diagram and sprint log.

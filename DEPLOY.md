# Putting the app online

One Node server serves both the API and the built app. Use a host that keeps the
server running and gives it a disk that survives restarts, and Node 24.

## 1. Settings

Set these in the host's settings, never in the repository.

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `CLIENT_URL` | the site's address, for example `https://commute.example.com` |
| `JWT_SECRET` | a new random value: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FIELD_ENCRYPTION_KEY` | a new random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `TRUST_PROXY` | `1` (most hosts put one proxy in front) |
| `FORCE_HTTPS` | `true` |
| `DATABASE_PATH` | a file on the persistent disk, for example `/data/commute.db` |

Add the `SUPABASE_*`, `GROQ_API_KEY` and `GOOGLE_CLIENT_ID` values you use. Names
beginning `VITE_` are built into the app, so set them before building.

Do not copy `ENABLE_HSTS=false` from a development `.env`.

Changing `JWT_SECRET` later signs everyone out. Losing `FIELD_ENCRYPTION_KEY`
makes encrypted data unreadable, so keep a copy somewhere safe.

## 2. Commands

Build:

    npm install --prefix backend && npm install --prefix frontend --include=dev && npm run build

Start:

    npm start

Health check address: `/health`

## 3. After the first start

- Open the site, create an account, plan a route, sign out and back in.
- In Supabase, run `backend/db/supabase_lockdown.sql`, then add the site's address
  under Authentication > URL Configuration.
- Point a free uptime monitor at `/health` so you hear about it when the site is down.

## Looking after it

- The database is copied every day into a `backups` folder beside it, and the
  last 7 copies are kept. They are on the same disk, so also download one now and
  then. They contain personal data.
- To see which fares and times students say are wrong, run on the server:
  `node backend/scripts/trip_check_report.js`

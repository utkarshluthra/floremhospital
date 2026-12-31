# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Florem Hospital's public website (English, Hindi, Punjabi) plus the staff editor at `/admin`. One Vercel project, plain JavaScript (ESM, Node 22), no framework or bundler. `README.md` describes every feature and the deployment steps.

## Deployment

Vercel deploys from GitHub: production from `main`, and a preview for any other branch unless `git.deploymentEnabled` in `vercel.json` turns it off. The tables are created and updated by the first request a deployment serves (`lib/migrate.js`).

## Commands

```bash
npm ci
# Local site on a throwaway in-memory Postgres (PGlite), no accounts needed
DEV_DB_MEMORY=1 PORT=3100 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=changeme1234 npm run dev
# In another shell: all checks
BASE=http://localhost:3100 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=changeme1234 npm test
```

- Without `DEV_DB_MEMORY`, data persists in `.devdata/pg`; uploads always go to `.devdata/uploads`. Delete `.devdata/` to start fresh.
- `DEV_DEMO=1` with `DEV_DB_MEMORY=1` adds made-up staff and diaries and prints the sign-ins. Leave it unset for the tests.
- If `DATABASE_URL`/`POSTGRES_URL` or a `BLOB_*` variable is set, the dev server uses the **real** service. Leave them unset for local work.
- `npm test` runs two scripts, with no single-test option. `scripts/smoke-test.mjs` needs that server, writes data and wants a fresh one. `scripts/staff-test.mjs` (hospital roles, Connect, calendar) starts its own server and a stand-in for Connect and runs alone: `node scripts/staff-test.mjs`.
- There is no lint, typecheck or build step and no CI workflow.

## Architecture

**Request path.** `vercel.json` rewrites `/api/*`, `/careers`, `/blog/:slug` and `/sitemap.xml` to the single function `api/router.js` with the original path in `?__path=`. It loads `lib/routes.js`, whose `ROUTES` table (`[method, regex, handler, opts]`, plus `CAREER_ROUTES` and `MEDIA_ROUTES`) picks the handler. Handlers take `(request, url, params)`, return a web `Response` through `json()`, and throw `HttpError` for expected failures. Everything else in `public/` is static. `scripts/dev-server.mjs` reads the same `vercel.json`, so routing and headers match production.

**Access control is per handler.** There is no middleware: every admin handler calls `requireUser(req, { admin | world | perm | screen })` from `lib/auth.js`. That call also requires the `X-Florem: 1` header on writes (CSRF) and enforces the forced password change. `users.role` is `admin` or `editor`. An `editor` row with a `staff_role` (front_desk, on_call, doctor, clinical_lead) is hospital staff: no articles, only the patient screens listed for that role in `STAFF_SCREENS`. An `editor` row with neither a `staff_role` nor `worlds` has no access until an admin gives it some (accounts that had the removed nurse role). Website editors get workspaces (`worlds`: `mc` = Ob/Gyn, `care` = Blue) and `perms` (`PERMS` in `lib/auth.js`). `admin` passes every check. Opening or acting on a patient case, and role changes, go to `access_log` through `logAccess()`: ids only, never patient details. Changing someone's access bumps `token_version`, which signs them out.

**Connect link.** `lib/connect.js` signs calls to the WhatsApp assistant, Florem Pregnancy Connect, and checks its signed `POST /api/bridge/events`. Add a patient screen through `callConnect()` or `connectList()` with `requireUser(req, { screen })`. Store no chat or case on this site, and show a failed call as a failure, never as an empty list.

**Calendar.** `lib/calendar.js` owns free times, booking and moving; Connect reaches it through `lib/bridge-bookings.js`, staff through `lib/bookings.js`. The exclusion constraint `bookings_no_overlap` is what prevents double booking; `guarded()` turns its errors (23P01, or 40P01 when several write at once) into a 409. The diary `FLRM` is the hospital's shared one and belongs to no doctor (`SHARED_DIARY`). A change Connect must hear about is written to `connect_outbox` in the same statement (`queueEvent`) and sent by `flushOutbox()`; there are no background jobs. `lib/payments.js` holds the payment rules: online money is `paid_at`, desk money `desk_paid_at`, and only online money is refunded online. Times are India time, stored as `timestamptz`.

**Database.** `lib/db.js` exposes `q()` and `one()`, one statement per call over Neon's HTTP driver, with no transactions. Prevent races with constraints or a single conditional statement. The dev server swaps in PGlite through `globalThis.__FLOREM_DEV_DB__`.

**Migrations.** `lib/migrate.js` runs on the first request of each function instance. To change the schema, append idempotent statements to `SCHEMA` and raise `VERSION`; the whole list is replayed. `CREATE TABLE IF NOT EXISTS` does not alter an existing table, so changed columns or CHECKs need their own `ALTER`. One-off data changes claim a key in `meta`.

**Admin screens.** One vanilla JS file, `public/admin/admin.js`, styled by `admin.css`. Hash routes are `#/<world>/<view>`. A new screen needs a nav link in `renderShell()`, a branch in `route()` and a `viewX(main)` function; follow `viewQueries`. Reuse `api()`, `toast()`, `openDialog()`, `confirmDialog()` and the CSS variables, which switch per workspace. Pass user text through `esc()`. `/admin` has a strict CSP: no inline scripts, and requests only to this site and Vercel Blob. Refresh is by polling (`viewTimer`), not push.

**Public pages.** `public/index.html`, `public/hi/` and `public/pa/` are generated from `design-source/`; edit the source there, not only the output. The build also needs original photos kept outside the repository (README, "Changing the public site's design"). Articles, doctors, jobs and replaced photos load from the API at run time.

**Phone numbers.** Call-back requests store 10 digits without the country code; bookings store `91XXXXXXXXXX`, the form Connect uses.

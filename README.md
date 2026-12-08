# CyberTime — Accounts and Authentication

CyberTime is the account and member-management foundation for the approved Internet Cafe Account Billing & Self-Service Time Extension System.

## Features

- Patron, cashier, and admin roles with role-aware dashboards.
- Patron self-registration using username, email, password, and optional Student ID; self-registered balances start at zero.
- Cashier/admin registration of patrons with optional initial cash deposits.
- Username or Student ID login, BCrypt password hashing, PostgreSQL-backed sessions, secure cookies, logout, and backend role checks.
- Profile viewing and editing for the signed-in account only.
- Patron dashboard with the latest ten account balance transactions.
- Password changes that require the current password, validate confirmation, hash the new password, and end active sessions.
- Forgot-password email recovery using a random, hashed, single-use token with a 30-minute expiry. Requests are rate-limited to five per 15 minutes.
- Cashier workstation floor with live session status, remaining time, session start/end, and station cash top-ups.
- Staff session history with Manila-time date filters, recorded charges, end details, and paginated results.
- Admin-managed time packages and prepaid session start/extension with an atomic balance ledger.
- Patron live session countdown and a two-minute low-time prompt; countdown continues locally during short network interruptions.

## Setup

Requirements: Node.js 20+, npm, and PostgreSQL 15+ (local PostgreSQL or Supabase). Copy `.env.example` to `.env`, then set `DATABASE_URL`, a long random `SESSION_SECRET`, and the SMTP settings below. Run `server/schema.sql` in the Supabase SQL Editor or with `psql`; the script adds the Increment 2 profile/reset schema and Increment 3 workstation, rate-package, session, and ledger fields, creates the PostgreSQL session table, enables RLS, and removes `anon`/`authenticated` access from sensitive tables. CyberTime's API accesses them through its private PostgreSQL connection.

```powershell
Copy-Item .env.example .env
# Edit .env with your database, session, and mail settings.
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` requests to the API on port 8080.

After applying the schema, sign in as an admin, open **Workstations**, add the cafe PCs, and configure the rate packages (for example 1 Hour, 3 Hours, or Night Rate) and prices from the approved cafe tariff. No Windows client installation or special Windows permissions are needed. Cashiers can start a paid session by assigning a patron, station, and package. Session packages are charged from the patron's balance when a session starts or is extended.

Run the backend/API tests and production frontend build:

```powershell
npm test
npm run build
```

`npm test` runs the Node.js built-in test runner (`node --test`), including route-level hardening and integration tests. The route tests use an isolated fake database and do not require live PostgreSQL or SMTP credentials. This repository uses Node/Express rather than Spring Boot, so `./mvnw test` does not apply.

### SMTP for password recovery

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, and `APP_ORIGIN` in `.env`. Use an app password or provider-issued SMTP credential. Never commit `.env`. If SMTP is not configured, the app disables recovery and does not reveal reset tokens.

### First staff account

Create the first cashier/admin account directly in PostgreSQL. Generate a BCrypt hash:

```powershell
node -e "import('bcryptjs').then(async b=>console.log(await b.hash('Use-A-Temporary-Password!',12)))"
```

Then insert it (set role to `ADMIN` for the owner):

```sql
INSERT INTO users(username, email, password_hash, role)
VALUES ('cashier', 'cashier@example.com', '<paste-bcrypt-hash>', 'CASHIER');
```

Have staff set an email for existing patron records before those members need email password recovery. Patron accounts can add/update their email under **Profile & Security**.

## API summary

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET /api/profile`, `GET /api/profile/transactions`, `PUT /api/profile`, `PUT /api/profile/password`
- `GET /api/users`, `POST /api/users`, `POST /api/users/:id/topups` (cashier/admin only)
- `GET /api/sessions/me`, `GET /api/sessions/packages`, `POST /api/sessions/me/extensions` (patron)
- `GET /api/operations/floor`, `GET /api/operations/sessions` (staff session history; date range limited to 31 days), `GET /api/operations/rates`, `POST /api/operations/stations`, `POST /api/operations/rates`, `PUT /api/operations/rates/:id`, `POST /api/operations/stations/:stationId/sessions`, `POST /api/operations/stations/:stationId/topups`, `POST /api/operations/stations/:stationId/end` (role-protected staff operations)

## Project structure

```text
server/config/       Environment and SMTP settings
server/db/           PostgreSQL pool
server/middleware/   Authentication, roles, rate limiting, async errors
server/routes/       API endpoint mappings
server/controllers/  Request validation and application operations
server/services/     Session helpers and email delivery
server/app.js        Express setup and route registration
server/schema.sql    Database schema and additive Increment 2/3 migrations
src/api/             HTTP client and auth/member/profile/session/operations calls
src/components/      Shared UI components, including the session HUD
src/pages/           Sign-in, dashboard, workstation, member, profile, and reset screens
src/App.jsx          Session state and page coordination
```

To trace a bug, follow the API path from `server/routes/` to `server/controllers/`, then to `server/db/` or `server/services/`. For UI issues, follow `src/pages/` to the matching call in `src/api/`.

## Increment 3 implementation notes

Apply the updated `server/schema.sql` before using session billing. It adds rate packages, sessions, ledger references, and session-end audit fields. Cash top-ups are recorded by staff; hosted online checkout is not included. Session timers are browser-based and do not lock or restrict access to a Windows PC when time expires.

The approved SRS describes a Spring Boot API, while the existing Increments 1 and 2 backend is Node/Express. This increment preserves the existing stack to avoid replacing working authentication and profile features.

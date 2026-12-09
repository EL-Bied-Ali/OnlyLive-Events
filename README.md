# OnlyLive Events

Independent ticketing platform for OnlyLive live events in Morocco.

## Prerequisites

- Node.js 24 or newer and npm. The required Node version is declared in `package.json`.
- PostgreSQL 16 or newer.
- A local PostgreSQL role that can create databases and run migrations. The examples use the `onlylive` role from `.env.example`.
- For browser tests, either a Chromium browser installed by Playwright or an installed Chromium-compatible executable such as Microsoft Edge.

## Install dependencies

Run from the repository root:

```sh
npm ci
```

This installs the versions pinned in `package-lock.json` and runs the Prisma client generation postinstall script.

## Configure local environment

Copy the example file.

PowerShell:

```powershell
Copy-Item .env.example .env
```

Bash:

```bash
cp .env.example .env
```

Edit `.env` and set three distinct local PostgreSQL URLs. The example values below match the checked-in `.env.example` defaults. Change the username, password, host, or port if your local PostgreSQL server uses different values.

```dotenv
DATABASE_URL="postgresql://onlylive:onlylive@localhost:5432/onlylive_dev"
TEST_DATABASE_URL="postgresql://onlylive:onlylive@localhost:5432/onlylive_test"
E2E_DATABASE_URL="postgresql://onlylive:onlylive@localhost:5432/onlylive_e2e"
```

`DATABASE_URL` is the development database. `TEST_DATABASE_URL` is used by Vitest. `E2E_DATABASE_URL` is reserved for Playwright. Its host must be localhost or loopback, its database name must contain a separate `e2e` segment, and its URL must not contain query parameters. Never point any of these URLs at shared, staging, or production data.

Generate a different random value for each active secret in `.env`. Run this command once per secret and paste each result into the matching variable.

```sh
node -p "require('node:crypto').randomBytes(32).toString('base64')"
```

Set separate values for `NEXTAUTH_SECRET`, `ADMIN_SESSION_SECRET`, `FAKE_PSP_WEBHOOK_SECRET`, `INTERNAL_API_SECRET`, and `RATE_LIMIT_KEY_SECRET`. `CRON_SECRET` is optional. If enabled, give it at least 16 random characters. Keep `.env` local and out of version control. Leave the local fake-payment configuration from `.env.example` in place for development.

## Create the three local databases

Create each database on your local PostgreSQL server. Run these commands as the role used in the three URLs. The role must have permission to create databases. The examples use the default `.env.example` username and PostgreSQL port.

PowerShell:

```powershell
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_dev;"
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_test;"
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_e2e;"
```

Bash:

```bash
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_dev;"
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_test;"
psql -h localhost -p 5432 -U onlylive -d postgres -c "CREATE DATABASE onlylive_e2e;"
```

## Apply development and test migrations

Apply the checked-in migrations to the development database with the repository script. Prisma reads `DATABASE_URL` from `.env`.

PowerShell:

```powershell
npm run prisma:migrate
```

Bash:

```bash
npm run prisma:migrate
```

Apply the same migration history to the separate test database. This command loads `.env`, temporarily assigns `TEST_DATABASE_URL` to `DATABASE_URL` in the Prisma child process, and runs `prisma migrate deploy`. It does not edit `.env`.

PowerShell:

```powershell
node --% -e "require('dotenv').config(); if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is required'); process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; const { spawnSync } = require('node:child_process'); const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { env: process.env, stdio: 'inherit' }); if (result.error) throw result.error; process.exit(result.status ?? 1);"
```

`--%` preserves the JavaScript quotes when running this command in Windows PowerShell 5.1.

Bash:

```bash
node -e 'require("dotenv").config(); if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL is required"); process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; const { spawnSync } = require("node:child_process"); const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "inherit" }); if (result.error) throw result.error; process.exit(result.status ?? 1);'
```

Do not migrate or seed the Playwright database manually. `npm run test:e2e` prepares it before each run.

## Create an explicit local admin account

The development seed creates the `Casablanca Arena` venue and the sample Tiakola event. It creates a `super_admin` only when both `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` are explicitly supplied to `npm run seed`. Choose your own local email and password. The password must contain 16 to 200 characters. Supplying only one variable fails validation. There is no default admin account or default password.

PowerShell:

```powershell
$env:ADMIN_SEED_EMAIL = Read-Host "Admin email"
$securePassword = Read-Host "Admin password (16+ characters)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:ADMIN_SEED_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  npm run seed
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
  Remove-Item Env:ADMIN_SEED_EMAIL, Env:ADMIN_SEED_PASSWORD -ErrorAction SilentlyContinue
}
```

Bash:

```bash
read -r -p "Admin email: " ADMIN_SEED_EMAIL
read -r -s -p "Admin password (16+ characters): " ADMIN_SEED_PASSWORD
printf '\n'
export ADMIN_SEED_EMAIL ADMIN_SEED_PASSWORD
npm run seed
unset ADMIN_SEED_EMAIL ADMIN_SEED_PASSWORD
```

The seed hashes the password and does not print it. Running `npm run seed` without both variables skips admin creation.

## Create a future event in the local admin

Start the development server:

```sh
npm run dev
```

Open `http://localhost:3000/admin/login` and sign in with the admin credentials you just created. Open `/admin/events/new`. The seed has already created `Casablanca Arena`, so select it in the venue field. Create another venue on this page only if you need one.

Create a fictional event with these settings:

- Set `Titre`, `URL courte`, and `Description`.
- Set `Statut` to `En vente`.
- Choose a future `Début` and a `Ouverture des portes` before it.
- Set `Ouverture des ventes` to a time in the past and `Clôture des ventes` to a future time before the event starts. The sales window must include the current time.
- Enter all date/time values as Morocco wall-clock times (`Africa/Casablanca`).
- Submit `Créer l'événement`.

The sample Tiakola event is dated 5 December 2026. It is hidden from the public homepage after that Morocco calendar day because the public catalogue only includes events whose start date is today or later in Morocco. The seed intentionally keeps the original sample date. Create a new future event through the admin instead of changing the Tiakola event date.

To make the fictional event purchasable, open `/admin/events`, select `Gérer` on the new event, and add a ticket category. Enter a name, a capacity greater than zero, an order such as `0`, and leave `Active` checked. In `Ajouter une phase de vente`, enter a phase name, a price in MAD such as `100.00`, a start time in the past, an end time after now and before the event starts, and an order such as `0`. Check the phase's `Active` box before selecting `Créer la phase`.

Open `http://localhost:3000/`. The new future event should appear on the homepage. Its active category and active sales phase provide an available ticket offer while the event and phase sales windows are open.

## Install or select a Playwright browser

If no compatible browser is already installed, install Playwright Chromium.

PowerShell or Bash:

```sh
npx playwright install chromium
```

On Linux, if the browser's system libraries are missing, install Chromium and its required system dependencies with:

```sh
npx playwright install --with-deps chromium
```

An existing Chromium-compatible browser can be used without downloading Playwright Chromium. Set `PLAYWRIGHT_CHROMIUM_PATH` in the current shell to the full path of its executable. For example, on a standard 64-bit Windows installation with Edge:

```powershell
$env:PLAYWRIGHT_CHROMIUM_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
```

In Bash, set it to the installed browser executable:

```bash
export PLAYWRIGHT_CHROMIUM_PATH="/absolute/path/to/chromium-or-msedge"
```

The Playwright configuration uses this executable when the variable is set.

## Run tests

Run the unit and integration suites against `TEST_DATABASE_URL`:

```sh
npm test
```

Run the complete browser suite:

```sh
npm run test:e2e
```

`npm run test:e2e` first runs `scripts/prepare-e2e-db.ts`. That script validates that `E2E_DATABASE_URL` is a distinct loopback database, resets it, applies the Prisma migrations, and loads only the dedicated fixture from `scripts/seed-e2e.ts`. Playwright then builds and starts its own production-mode Next.js server. The E2E database is reset on every run and must contain no data that needs to be kept.

Optional checks:

```sh
npm run lint
npm run typecheck
npm run build
```

The npm scripts are declared in `package.json`. See `docs/ARCHITECTURE.md` and `docs/SECURITY.md` for architecture and security details.

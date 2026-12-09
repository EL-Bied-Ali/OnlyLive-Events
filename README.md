# OnlyLive Events

Independent ticketing platform for OnlyLive live events in Morocco.

## Prerequisites

- Node.js 24 or newer (`package.json` declares `engines.node: ">=24.0.0"`).
- npm.
- PostgreSQL 16, the version documented for local development in `docs/ARCHITECTURE.md`. The Prisma schema selects PostgreSQL and does not declare a separate lower minimum.

## Local setup

Install dependencies:

```sh
npm install
```

Create three separate, disposable local databases. Run this SQL while connected to your local PostgreSQL server as the role that will be used in the database URLs:

```sql
CREATE DATABASE onlylive_dev;
CREATE DATABASE onlylive_test;
CREATE DATABASE onlylive_e2e;
```

Copy the example configuration and edit `.env`:

```sh
cp .env.example .env
```

Set the database URLs to your local PostgreSQL credentials and keep the database names distinct. All three databases must be disposable and local. Never point them at shared, staging, or production data:

- `DATABASE_URL` -> `onlylive_dev` for local application data.
- `TEST_DATABASE_URL` -> `onlylive_test` for Vitest unit and integration tests.
- `E2E_DATABASE_URL` -> `onlylive_e2e` for Playwright. It must use localhost/loopback, include an `e2e` segment in the database name, and remain distinct from the other two databases.

Generate a fresh value for each active secret in `.env` with the command documented in `.env.example`:

```sh
openssl rand -base64 32
```

Use separate generated values for `NEXTAUTH_SECRET`, `ADMIN_SESSION_SECRET`, `FAKE_PSP_WEBHOOK_SECRET`, `INTERNAL_API_SECRET`, and `RATE_LIMIT_KEY_SECRET`. If you enable the optional `CRON_SECRET`, use at least 16 random characters. Keep these local values out of version control. Leave the local URL and fake payment settings from `.env.example` in place for local development.

Apply the existing Prisma migrations to `DATABASE_URL`:

```sh
npm run prisma:migrate
```

### Create the initial admin account

The seed creates or updates a `super_admin` only when both `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` are set for that run. Choose the email and a unique password of 16–200 characters. The seed hashes the password and does not print credentials. If neither variable is set, admin creation is skipped. If only one is set, seed validation fails. The seed also ensures the sample event data.

In PowerShell, enter the password through a secure prompt, run the seed, and clear the temporary environment variables:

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

In Bash, use a hidden password prompt in the current shell:

```sh
read -r -p "Admin email: " ADMIN_SEED_EMAIL
read -r -s -p "Admin password (16+ characters): " ADMIN_SEED_PASSWORD
printf '\n'
export ADMIN_SEED_EMAIL ADMIN_SEED_PASSWORD
npm run seed
unset ADMIN_SEED_EMAIL ADMIN_SEED_PASSWORD
```

Start the development server:

```sh
npm run dev
```

## Validation commands

Run the following checks from the repository root:

```sh
npm run lint
npm run typecheck
npm run build
npm test
npm run test:e2e
```

- `npm run lint` runs ESLint.
- `npm run typecheck` runs TypeScript without emitting files.
- `npm run build` creates the Next.js production build.
- `npm test` runs the Vitest unit and integration suites. `TEST_DATABASE_URL` is required. The test setup redirects Prisma to that database and refuses to run without it.
- `npm run test:e2e` prepares the isolated Playwright database, then runs the browser tests. Preparation resets `E2E_DATABASE_URL` before each run, so that database must be disposable and local. Playwright builds and starts its own production-mode server.

The npm scripts above are declared in `package.json`. See `docs/ARCHITECTURE.md` and `docs/SECURITY.md` for architecture and security details.

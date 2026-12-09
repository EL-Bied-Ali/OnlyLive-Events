import "dotenv/config";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { assertSafeE2eDatabase } from "./e2eDatabaseSafety";

const require = createRequire(import.meta.url);
const prismaCliPath = resolve(dirname(require.resolve("prisma/package.json")), "build/index.js");
const tsxCliPath = resolve(dirname(require.resolve("tsx/package.json")), "dist/cli.mjs");

function runNodeCli(cliPath: string, args: string[], databaseUrl: string | undefined, commandName: string): void {
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...(databaseUrl ? { DATABASE_URL: databaseUrl } : {}),
    },
    stdio: "inherit",
    shell: false,
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${commandName} failed with exit code ${result.status ?? "unknown"}`);
  }
}

const safeDatabase = assertSafeE2eDatabase({
  e2eDatabaseUrl: process.env.E2E_DATABASE_URL,
  developmentDatabaseUrl: process.env.DATABASE_URL,
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
});

console.log(`Preparing isolated Playwright database: ${safeDatabase.databaseName}`);

// migrate reset is intentionally destructive. assertSafeE2eDatabase() limits
// it to an explicitly named local/loopback e2e database, rejects ambiguous
// connection-string options, and refuses the configured dev/Vitest DBs.
// Seed only the dedicated purchase-flow fixture, never the demo catalogue.
runNodeCli(prismaCliPath, ["migrate", "reset", "--force"], safeDatabase.canonicalUrl, "Prisma migrate reset");
// Let the seed validate the original DATABASE_URL against E2E_DATABASE_URL
// before it pins its Prisma client to the validated E2E database.
runNodeCli(tsxCliPath, ["scripts/seed-e2e.ts"], undefined, "E2E fixture seed");

console.log("Isolated Playwright database is ready.");

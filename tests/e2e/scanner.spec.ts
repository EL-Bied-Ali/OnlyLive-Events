import crypto from "node:crypto";
import { test, expect } from "@playwright/test";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

const scannerEmail = `door-scanner-${crypto.randomUUID()}@test.onlylive.ma`;
const supportEmail = `support-${crypto.randomUUID()}@test.onlylive.ma`;
const password = "ScannerE2ETestPassword123!";
const appOrigin = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? "3100"}`;
let eventId: string;

test.beforeAll(async () => {
  const [passwordHash, event] = await Promise.all([
    hashPassword(password),
    prisma.event.findFirstOrThrow({ where: { status: { in: ["published", "on_sale", "sold_out", "closed"] } } }),
  ]);
  eventId = event.id;
  await prisma.adminUser.createMany({
    data: [
      { email: scannerEmail, passwordHash, name: "Scanner Porte A", role: "scanner" },
      { email: supportEmail, passwordHash, name: "Support E2E", role: "support" },
    ],
  });
});

test.afterAll(async () => {
  const testUsers = await prisma.adminUser.findMany({
    where: { email: { in: [scannerEmail, supportEmail] } },
    select: { id: true },
  });
  await prisma.ticketScan.deleteMany({
    where: { scannerAdminUserId: { in: testUsers.map(({ id }) => id) } },
  });
  await prisma.adminUser.deleteMany({ where: { email: { in: [scannerEmail, supportEmail] } } });
});

test("an unauthenticated visitor cannot call the scanner API", async ({ request }) => {
  const response = await request.post("/api/scanner/scan", {
    data: { eventId, validationToken: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
  });
  expect(response.status()).toBe(401);
});

test("scanner staff can sign in and securely reject an unknown ticket", async ({ page }) => {
  await page.goto("/scanner");
  await page.waitForURL("/scanner/login");
  await page.getByLabel("Email").fill(scannerEmail);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Ouvrir le scanner" }).click();
  await page.waitForURL("/scanner");

  const eventPicker = page.getByLabel("Événement contrôlé");
  await eventPicker.selectOption(eventId);
  await expect(eventPicker).toHaveValue(eventId);
  await expect(page.getByText("Événement contrôlé")).toBeVisible();

  // A valid scanner session is still insufficient for a custom mutation:
  // the session-bound synchronizer token must also be supplied.
  const missingCsrf = await page.request.post("/api/scanner/scan", {
    headers: { origin: appOrigin },
    data: { eventId, validationToken: "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB" },
  });
  expect(missingCsrf.status()).toBe(403);
  expect(await missingCsrf.json()).toMatchObject({ error: "CSRF_REJECTED" });

  const manualSummary = page.locator("details.scanner-manual summary");
  await manualSummary.focus();
  await page.keyboard.press("Enter");

  const validationInput = page.getByLabel("Code du billet");
  await expect(validationInput).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(validationInput).toBeFocused();
  await expect(validationInput).toHaveCSS("outline-width", "3px");
  await validationInput.fill("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");

  const verifyButton = page.getByRole("button", { name: "Vérifier" });
  await page.keyboard.press("Tab");
  await expect(verifyButton).toBeFocused();
  await expect(verifyButton).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("paragraph").filter({ hasText: /^Billet invalide$/ })).toBeVisible();
  await expect(page.getByText("Ce QR code ne correspond à aucun billet OnlyLive.")).toBeVisible();

  const scanner = await prisma.adminUser.findUniqueOrThrow({ where: { email: scannerEmail } });
  const scan = await prisma.ticketScan.findFirst({
    where: { scannerAdminUserId: scanner.id, eventId, result: "invalid" },
    orderBy: { scannedAt: "desc" },
  });
  expect(scan).not.toBeNull();
  expect(scan?.scannedToken).toMatch(/^sha256:/);
  expect(scan?.scannedToken).not.toContain("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
});

test("a support account cannot validate tickets", async ({ page }) => {
  const login = await page.request.post("/api/admin/login", {
    headers: { origin: appOrigin },
    data: { email: supportEmail, password },
  });
  expect(login.status()).toBe(200);

  const response = await page.request.post("/api/scanner/scan", {
    headers: { origin: appOrigin },
    data: { eventId, validationToken: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
  });
  expect(response.status()).toBe(403);
});

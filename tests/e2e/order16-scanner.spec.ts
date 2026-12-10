import crypto from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { E2E_EVENT } from "../../scripts/e2eFixture";

const suffix = crypto.randomUUID().slice(0, 10);
const adminEmail = `order16-refund-${suffix}@test.onlylive.ma`;
const scannerEmail = `order16-scanner-${suffix}@test.onlylive.ma`;
const password = "Order16ScannerPassword123!";
let eventId: string;

async function capture(page: Page, name: string) {
  const directory = process.env.ONLYLIVE_CAPTURE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, name), fullPage: true });
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
}

async function purchaseTicket(browser: Browser, email: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto("/register");
    await page.getByPlaceholder("Nom").fill("Order 16 Scanner Buyer");
    await page.getByPlaceholder("Email").fill(email);
    await page.getByPlaceholder(/Mot de passe/).fill("Order16BuyerPassword123!");
    await page.getByPlaceholder(/Téléphone/).fill("0612345681");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await page.waitForURL("/");
    await page.goto(`/events/${E2E_EVENT.slug}`);
    await page.getByRole("button", { name: "Réserver" }).first().click();
    await page.waitForURL(/\/checkout\/hold\//);
    await page.getByRole("button", { name: "Payer" }).click();
    await page.waitForURL(/\/pay\/fake\//);
    await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
    await page.waitForURL(/\/orders\/([^/]+)$/);
    return new URL(page.url()).pathname.split("/").at(-1)!;
  } finally {
    await context.close();
  }
}

test.beforeAll(async () => {
  const [passwordHash, event] = await Promise.all([
    hashPassword(password),
    prisma.event.findUniqueOrThrow({ where: { slug: E2E_EVENT.slug } }),
  ]);
  eventId = event.id;
  await prisma.adminUser.createMany({
    data: [
      { email: adminEmail, passwordHash, name: "Order 16 Refund Admin", role: "admin" },
      { email: scannerEmail, passwordHash, name: "Order 16 Scanner", role: "scanner" },
    ],
  });
});

test.afterAll(async () => {
  const admins = await prisma.adminUser.findMany({
    where: { email: { in: [adminEmail, scannerEmail] } },
    select: { id: true },
  });
  const adminIds = admins.map((admin) => admin.id);
  await prisma.ticketScan.deleteMany({ where: { scannerAdminUserId: { in: adminIds } } });
  await prisma.refund.deleteMany({ where: { initiatedByAdminUserId: { in: adminIds } } });
  await prisma.adminUser.deleteMany({ where: { email: { in: [adminEmail, scannerEmail] } } });
});

test("scanner validates a ticket, rejects a duplicate, and rejects a refunded ticket on mobile", async ({ browser, page }) => {
  const validOrderId = await purchaseTicket(browser, `order16-valid-${suffix}@test.onlylive.ma`);
  const cancelledOrderId = await purchaseTicket(browser, `order16-cancelled-${suffix}@test.onlylive.ma`);
  const [validTicket, cancelledTicket] = await Promise.all([
    prisma.ticket.findFirstOrThrow({ where: { orderItem: { orderId: validOrderId } } }),
    prisma.ticket.findFirstOrThrow({ where: { orderItem: { orderId: cancelledOrderId } } }),
  ]);

  const adminContext = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const adminPage = await adminContext.newPage();
  await adminPage.goto("/admin/login");
  await adminPage.getByLabel("Email").fill(adminEmail);
  await adminPage.getByLabel("Mot de passe").fill(password);
  await adminPage.getByRole("button", { name: "Se connecter" }).click();
  await adminPage.waitForURL("/admin");
  await adminPage.goto(`/admin/orders/${cancelledOrderId}`);
  await adminPage.getByLabel("Motif").fill("Remboursement de contrôle ordre 16");
  await adminPage.getByRole("button", { name: "Rembourser" }).click();
  await expect(adminPage.getByText("Annulé", { exact: true })).toBeVisible();
  await expect(prisma.ticket.findUniqueOrThrow({ where: { id: cancelledTicket.id } })).resolves.toMatchObject({ status: "cancelled" });
  await adminContext.close();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/scanner/login");
  await page.getByLabel("Email").fill(scannerEmail);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Ouvrir le scanner" }).click();
  await page.waitForURL("/scanner");
  await page.getByLabel("Événement contrôlé").selectOption(eventId);
  await page.locator("details.scanner-manual summary").click();
  await expect(page.getByLabel("Code du billet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Vérifier" })).toBeVisible();

  await page.getByLabel("Code du billet").fill(validTicket.validationToken);
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.locator(".scanner-result p")).toHaveText("Entrée acceptée");
  await expectNoHorizontalOverflow(page);
  await capture(page, "scanner-valid-390.png");

  await page.getByLabel("Code du billet").fill(validTicket.validationToken);
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.locator(".scanner-result p")).toHaveText("Déjà scanné");
  await expectNoHorizontalOverflow(page);
  await capture(page, "scanner-already-used-390.png");

  await page.getByLabel("Code du billet").fill(cancelledTicket.validationToken);
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.locator(".scanner-result p")).toHaveText("Billet annulé");
  await expectNoHorizontalOverflow(page);
  await capture(page, "scanner-refunded-ticket-390.png");
});

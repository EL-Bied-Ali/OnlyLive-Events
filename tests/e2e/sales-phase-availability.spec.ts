import { test, expect } from "@playwright/test";
import { prisma } from "@/lib/db";
import { createTestCategoryWithOverrides, createTestUser } from "../helpers/fixtures";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

async function capture(page: import("@playwright/test").Page, name: string) {
  const directory = process.env.ONLYLIVE_CAPTURE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, name), fullPage: true });
}

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
}

async function simulateCompletedPurchase(input: {
  ticketCategoryId: string;
  salesPhaseId: string;
  userId: string;
  unitPriceCents: number;
  quantity: number;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.inventory.update({
      where: { ticketCategoryId: input.ticketCategoryId },
      data: { soldQuantity: { increment: input.quantity } },
    });
    await tx.reservation.create({
      data: {
        ticketCategoryId: input.ticketCategoryId,
        salesPhaseId: input.salesPhaseId,
        userId: input.userId,
        quantity: input.quantity,
        unitPriceCents: input.unitPriceCents,
        status: "converted",
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
  });
}

test("public availability respects phase quota and refreshes after a stale reservation", async ({ page }) => {
  const { venue, event, category, phase } = await createTestCategoryWithOverrides({
    totalQuantity: 10,
    phaseQuantityLimit: 2,
  });
  const alternateCategory = await prisma.ticketCategory.create({
    data: { eventId: event.id, name: "VIP", sortOrder: 1 },
  });
  await prisma.inventory.create({
    data: { ticketCategoryId: alternateCategory.id, totalQuantity: 5 },
  });
  await prisma.salesPhase.create({
    data: {
      ticketCategoryId: alternateCategory.id,
      name: "VIP",
      priceCents: 15000,
      startsAt: new Date(Date.now() - 3_600_000),
      phaseQuantityLimit: null,
    },
  });
  const otherBuyer = await createTestUser("phase-availability");
  const email = `phase-availability-${Date.now()}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";
  const generalCard = page.getByRole("heading", { name: "General", exact: true }).locator("xpath=../..");
  const vipCard = page.getByRole("heading", { name: "VIP", exact: true }).locator("xpath=../..");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/events/${event.slug}`);
  const quantity = generalCard.getByRole("combobox", { name: "Quantité de billets" });
  await expect(quantity.locator("option")).toHaveCount(2);
  await expect(generalCard.getByRole("status")).toContainText("2 billets disponibles pour ce tarif");
  await quantity.focus();
  await page.keyboard.press("ArrowDown");
  await expect(quantity).toHaveValue("2");
  await expectNoHorizontalOverflow(page);

  await generalCard.getByRole("button", { name: "Réserver" }).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?callbackUrl=%2Fevents%2F${event.slug}(%3F|$)`));
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.waitForURL(new RegExp(`/register\\?callbackUrl=%2Fevents%2F${event.slug}(%3F|$)`));
  await page.getByLabel("Nom").fill("E2E Phase Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL((url) => url.pathname === `/events/${event.slug}`);

  await expect(generalCard.getByRole("combobox", { name: "Quantité de billets" }).locator("option")).toHaveCount(2);
  await simulateCompletedPurchase({
    ticketCategoryId: category.id,
    salesPhaseId: phase.id,
    userId: otherBuyer.id,
    unitPriceCents: phase.priceCents,
    quantity: 1,
  });
  await generalCard.getByRole("combobox", { name: "Quantité de billets" }).selectOption("2");
  const staleReserveButton = generalCard.getByRole("button", { name: "Réserver" });
  await staleReserveButton.focus();
  await expect(staleReserveButton).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(generalCard.getByRole("alert")).toContainText("Cette phase tarifaire");
  const refreshedQuantity = generalCard.getByRole("combobox", { name: "Quantité de billets" });
  await expect(refreshedQuantity.locator("option")).toHaveCount(1);
  await expect(refreshedQuantity).toHaveValue("1");
  await expect(generalCard.getByText("1 billet disponible pour ce tarif")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await simulateCompletedPurchase({
    ticketCategoryId: category.id,
    salesPhaseId: phase.id,
    userId: otherBuyer.id,
    unitPriceCents: phase.priceCents,
    quantity: 1,
  });
  await page.reload();
  await expect(generalCard.getByRole("status")).toContainText("Ce tarif est épuisé");
  await expect(generalCard.getByRole("combobox", { name: "Quantité de billets" })).toHaveCount(0);
  await expect(vipCard.getByRole("button", { name: "Réserver" })).toBeVisible();
  await expect(page.getByText("Billets en vente", { exact: true })).toBeVisible();
  await vipCard.getByRole("button", { name: "Réserver" }).focus();
  await expect(vipCard.getByRole("button", { name: "Réserver" })).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await capture(page, "phase-availability-390.png");

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.reload();
  await expect(generalCard.getByRole("status")).toContainText("Ce tarif est épuisé");
  const desktopReserveButton = vipCard.getByRole("button", { name: "Réserver" });
  await expect(desktopReserveButton).toBeVisible();
  await desktopReserveButton.focus();
  await expect(desktopReserveButton).toBeFocused();
  await expect(page.getByText("Billets en vente", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "phase-availability-1366.png");

  const categoryIds = [category.id, alternateCategory.id];
  await prisma.reservation.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
  await prisma.inventory.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
  await prisma.salesPhase.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
  await prisma.ticketCategory.deleteMany({ where: { id: { in: categoryIds } } });
  await prisma.event.delete({ where: { id: event.id } });
  await prisma.venue.delete({ where: { id: venue.id } });
  await prisma.user.delete({ where: { id: otherBuyer.id } });
  await prisma.user.deleteMany({ where: { email } });
});

test("event detail uses singular availability wording for one remaining place", async ({ page }) => {
  const { event } = await createTestCategoryWithOverrides({ totalQuantity: 1 });

  await page.goto(`/events/${event.slug}`);

  const generalCard = page.getByRole("heading", { name: "General", exact: true }).locator("xpath=../..");
  await expect(generalCard.locator("span.live-ticket-stock")).toHaveText("1 place disponible");
});

test("an expired hold makes the last ticket available and purchasable again", async ({ page }) => {
  const { event } = await createTestCategoryWithOverrides({
    totalQuantity: 1,
    phaseQuantityLimit: 5,
  });
  const email = `expired-hold-${Date.now()}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/events/${event.slug}`);
  const categoryCard = page.getByRole("heading", { name: "General", exact: true }).locator("xpath=../..");
  await expect(categoryCard.getByRole("status")).toContainText("1 billet disponible pour ce tarif");
  await expectNoHorizontalOverflow(page);

  await categoryCard.getByRole("button", { name: "Réserver" }).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?callbackUrl=%2Fevents%2F${event.slug}(%3F|$)`));
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.waitForURL(new RegExp(`/register\\?callbackUrl=%2Fevents%2F${event.slug}(%3F|$)`));
  await page.getByLabel("Nom").fill("E2E Expired Hold Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL((url) => url.pathname === `/events/${event.slug}`);

  await categoryCard.getByRole("button", { name: "Réserver" }).click();
  await page.waitForURL(/\/checkout\/hold\//);
  const expiredHoldId = page.url().split("/").pop()!;
  await page.goto(`/events/${event.slug}`);
  await expect(categoryCard.getByText("Épuisé", { exact: true })).toBeVisible();
  await expect(categoryCard.getByRole("button", { name: "Réserver" })).toHaveCount(0);
  await capture(page, "expired-hold-sold-out-390.png");

  await prisma.reservation.update({
    where: { id: expiredHoldId },
    data: { expiresAt: new Date(Date.now() - 60_000) },
  });

  await page.goto(`/checkout/hold/${expiredHoldId}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "Le délai de cette réservation est terminé." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Retour au catalogue" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("button", { name: /Continuer vers/ })).toHaveCount(0);
  await page.goto(`/events/${event.slug}`);

  await page.reload();
  const holdBeforeNewAttempt = await prisma.reservation.findUnique({
    where: { id: expiredHoldId },
    select: { status: true },
  });
  expect(holdBeforeNewAttempt?.status).toBe("active");
  await expect(categoryCard.getByRole("status")).toContainText("1 billet disponible pour ce tarif");
  await expect(categoryCard.getByRole("button", { name: "Réserver" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "expired-hold-available-390.png");

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.reload();
  await expect(categoryCard.getByRole("status")).toContainText("1 billet disponible pour ce tarif");
  await expect(categoryCard.getByRole("button", { name: "Réserver" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "expired-hold-available-1366.png");

  await categoryCard.getByRole("button", { name: "Réserver" }).click();
  await page.waitForURL(/\/checkout\/hold\//);
  const replacementHoldId = page.url().split("/").pop()!;
  expect(replacementHoldId).not.toBe(expiredHoldId);
  const [expiredHold, replacementHold] = await Promise.all([
    prisma.reservation.findUnique({ where: { id: expiredHoldId }, select: { status: true } }),
    prisma.reservation.findUnique({ where: { id: replacementHoldId }, select: { status: true, quantity: true } }),
  ]);
  expect(expiredHold?.status).toBe("expired");
  expect(replacementHold).toMatchObject({ status: "active", quantity: 1 });

  await page.getByRole("button", { name: /Continuer vers le paiement sécurisé/ }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);
  await expect(page.getByRole("heading", { name: "Paiement confirmé" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir le billet/ })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await capture(page, "expired-hold-order-1366.png");

  await page.getByRole("link", { name: /Voir le billet/ }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expect(page.getByText("Billet valide")).toBeVisible();
  await capture(page, "expired-hold-ticket-1366.png");

  await prisma.event.update({ where: { id: event.id }, data: { status: "sold_out" } });
  await page.goto(`/events/${event.slug}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "Cet événement est complet." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Retour au catalogue" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("button", { name: "Réserver" })).toHaveCount(0);
});

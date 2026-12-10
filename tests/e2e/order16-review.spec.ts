import crypto from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

const suffix = crypto.randomUUID().slice(0, 10);
const adminEmail = `order16-admin-${suffix}@test.onlylive.ma`;
const adminPassword = "Order16AdminPassword123!";
const buyerEmail = `order16-buyer-${suffix}@test.onlylive.ma`;
const buyerPassword = "Order16BuyerPassword123!";
const eventSlug = `order16-paid-${suffix}`;
const eventTitle = "OnlyLive revue ordre 16";
let venueId: string;

function dateTimeLocal(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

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

test.beforeAll(async () => {
  const [venue, passwordHash] = await Promise.all([
    prisma.venue.findFirstOrThrow(),
    hashPassword(adminPassword),
  ]);
  venueId = venue.id;
  await prisma.adminUser.create({
    data: { email: adminEmail, passwordHash, name: "OnlyLive Order 16 Admin", role: "admin" },
  });
});

test.afterAll(async () => {
  const event = await prisma.event.findUnique({
    where: { slug: eventSlug },
    include: { ticketCategories: { select: { id: true } } },
  });
  if (event) {
    const categoryIds = event.ticketCategories.map((category) => category.id);
    await prisma.reservation.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
    await prisma.salesPhase.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
    await prisma.inventory.deleteMany({ where: { ticketCategoryId: { in: categoryIds } } });
    await prisma.ticketCategory.deleteMany({ where: { eventId: event.id } });
    await prisma.event.delete({ where: { id: event.id } });
  }
  await prisma.user.deleteMany({ where: { email: buyerEmail } });
  await prisma.adminUser.deleteMany({ where: { email: adminEmail } });
});

test("publishes a paid event and handles expired reservations and a sold-out event", async ({ page }) => {
  let paymentStartRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/checkout\/[^/]+\/start$/.test(new URL(request.url()).pathname)) {
      paymentStartRequests += 1;
    }
  });

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Mot de passe").fill(adminPassword);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("/admin");

  const startsAt = new Date(Date.now() + 45 * 86_400_000);
  const salesOpenAt = new Date(Date.now() - 3_600_000);
  const salesCloseAt = new Date(startsAt.getTime() - 3_600_000);
  await page.goto("/admin/events/new");
  await page.getByLabel("Titre").fill(eventTitle);
  await page.getByLabel("URL courte").fill(eventSlug);
  await page.getByLabel("Description").fill("Événement fictif de validation de la billetterie.");
  await page.locator('select[name="venueId"]').selectOption(venueId);
  await page.getByLabel("Statut").selectOption("on_sale");
  await page.getByLabel("Début (heure du Maroc)").fill(dateTimeLocal(startsAt));
  await page.getByLabel("Ouverture des portes").fill(dateTimeLocal(new Date(startsAt.getTime() - 7_200_000)));
  await page.getByLabel("Ouverture des ventes").fill(dateTimeLocal(salesOpenAt));
  await page.getByLabel("Clôture des ventes").fill(dateTimeLocal(salesCloseAt));
  await page.getByRole("button", { name: /Créer l’événement/ }).click();
  await expect(page.getByText("Événement créé", { exact: true })).toBeVisible();

  const event = await prisma.event.findUniqueOrThrow({ where: { slug: eventSlug } });
  await page.goto(`/admin/events/${event.id}`);
  const categoryForm = page.getByRole("button", { name: "Ajouter la catégorie" }).locator("xpath=ancestor::form");
  await categoryForm.getByLabel("Nom").fill("Balcon");
  await categoryForm.getByLabel("Capacité").fill("24");
  await categoryForm.getByRole("button", { name: "Ajouter la catégorie" }).click();
  await expect.poll(() => prisma.ticketCategory.count({ where: { eventId: event.id, name: "Balcon" } })).toBe(1);

  const category = await prisma.ticketCategory.findFirstOrThrow({ where: { eventId: event.id, name: "Balcon" } });
  const phaseDetails = page.locator("details.admin-new-phase");
  await phaseDetails.locator("summary").click();
  const phaseForm = phaseDetails.locator("form");
  await phaseForm.getByLabel("Phase").fill("Tarif réduit");
  await phaseForm.getByLabel("Prix (MAD)").fill("249.00");
  await phaseForm.getByLabel("Début").fill(dateTimeLocal(salesOpenAt));
  await phaseForm.getByLabel("Fin").fill(dateTimeLocal(salesCloseAt));
  await phaseForm.getByLabel("Plafond").fill("24");
  await phaseForm.getByLabel("Ordre").fill("0");
  await phaseForm.getByLabel("Active").check();
  await phaseForm.getByRole("button", { name: "Créer la phase" }).click();
  await expect.poll(() => prisma.salesPhase.count({ where: { ticketCategoryId: category.id, name: "Tarif réduit" } })).toBe(1);

  await page.goto(`/events/${eventSlug}`);
  await expect(page.getByRole("heading", { name: eventTitle })).toBeVisible();
  await expect(page.getByText(/249\.00 MAD/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Réserver" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "event-paid-offer-1366.png");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register");
  await page.getByPlaceholder("Nom").fill("OnlyLive Order 16 Buyer");
  await page.getByPlaceholder("Email").fill(buyerEmail);
  await page.getByPlaceholder(/Mot de passe/).fill(buyerPassword);
  await page.getByPlaceholder(/Téléphone/).fill("0612345680");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("/");
  await page.goto(`/events/${eventSlug}`);
  await page.getByRole("button", { name: "Réserver" }).click();
  await page.waitForURL(/\/checkout\/hold\//);
  const reservationId = new URL(page.url()).pathname.split("/").at(-1)!;
  await prisma.reservation.update({
    where: { id: reservationId },
    data: { status: "expired", expiresAt: new Date(Date.now() - 1_000) },
  });
  await page.reload();
  await expect(page.getByText("Votre réservation a expiré.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Payer" })).toBeDisabled();
  await expectNoHorizontalOverflow(page);
  await capture(page, "reservation-expired-390.png");
  const expiredCatalogLinkVisible = await page.getByRole("link", { name: "Retour au catalogue" }).isVisible().catch(() => false);

  await prisma.inventory.update({
    where: { ticketCategoryId: category.id },
    data: { totalQuantity: 24, reservedQuantity: 0, soldQuantity: 24 },
  });
  await prisma.event.update({ where: { id: event.id }, data: { status: "sold_out" } });
  await page.goto(`/events/${eventSlug}`);
  await expect(page.getByRole("heading", { name: eventTitle })).toBeVisible();
  const soldOutMessageVisible = await page.getByRole("alert").filter({ hasText: /complet/i }).isVisible().catch(() => false);
  const soldOutCatalogLinkVisible = await page.getByRole("link", { name: "Retour au catalogue" }).isVisible().catch(() => false);
  const reserveButtonCount = await page.getByRole("button", { name: "Réserver" }).count();
  await expectNoHorizontalOverflow(page);
  await capture(page, "event-sold-out-390.png");

  expect({
    expiredCatalogLinkVisible,
    soldOutMessageVisible,
    soldOutCatalogLinkVisible,
    reserveButtonCount,
    paymentStartRequests,
  }).toEqual({
    expiredCatalogLinkVisible: true,
    soldOutMessageVisible: true,
    soldOutCatalogLinkVisible: true,
    reserveButtonCount: 0,
    paymentStartRequests: 0,
  });
});

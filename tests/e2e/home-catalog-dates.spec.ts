import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { prisma } from "@/lib/db";
import { startOfMoroccoDay } from "@/lib/formatEventDate";

const createdEventIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdVenueIds: string[] = [];

async function createVenue() {
  const venue = await prisma.venue.create({
    data: { name: "Catalogue Date Venue", addressLine1: "1 Test Avenue", city: "Casablanca" },
  });
  createdVenueIds.push(venue.id);
  return venue;
}

async function createEvent(input: {
  venueId: string;
  title: string;
  startsAt: Date;
  status: "published" | "on_sale";
}) {
  const event = await prisma.event.create({
    data: {
      slug: `catalog-date-${crypto.randomUUID()}`,
      title: input.title,
      description: "Événement de test pour le catalogue public.",
      venueId: input.venueId,
      startsAt: input.startsAt,
      salesOpenAt: new Date(Date.now() - 86_400_000),
      salesCloseAt: new Date(Date.now() + 7 * 86_400_000),
      status: input.status,
    },
  });
  createdEventIds.push(event.id);
  return event;
}

test.afterEach(async () => {
  if (createdCategoryIds.length > 0) {
    await prisma.salesPhase.deleteMany({ where: { ticketCategoryId: { in: createdCategoryIds } } });
    await prisma.inventory.deleteMany({ where: { ticketCategoryId: { in: createdCategoryIds } } });
    await prisma.ticketCategory.deleteMany({ where: { id: { in: createdCategoryIds } } });
    createdCategoryIds.length = 0;
  }
  if (createdEventIds.length > 0) {
    await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    createdEventIds.length = 0;
  }
  if (createdVenueIds.length > 0) {
    await prisma.venue.deleteMany({ where: { id: { in: createdVenueIds } } });
    createdVenueIds.length = 0;
  }
});

test("the catalogue keeps today's started event and still allows reservations", async ({ page }) => {
  const venue = await createVenue();
  const now = new Date();
  const todayStart = startOfMoroccoDay(now);
  const yesterday = await createEvent({
    venueId: venue.id,
    title: "Événement de la veille",
    startsAt: new Date(todayStart.getTime() - 60_000),
    status: "published",
  });
  const today = await createEvent({
    venueId: venue.id,
    title: "Événement du jour déjà commencé",
    startsAt: new Date(now.getTime() - 60_000),
    status: "on_sale",
  });
  const tomorrow = await createEvent({
    venueId: venue.id,
    title: "Événement à venir",
    startsAt: new Date(todayStart.getTime() + 2 * 86_400_000),
    status: "published",
  });
  const category = await prisma.ticketCategory.create({
    data: { eventId: today.id, name: "General", sortOrder: 0 },
  });
  createdCategoryIds.push(category.id);
  await prisma.inventory.create({ data: { ticketCategoryId: category.id, totalQuantity: 5 } });
  await prisma.salesPhase.create({
    data: {
      ticketCategoryId: category.id,
      name: "Tarif standard",
      priceCents: 10000,
      startsAt: new Date(now.getTime() - 3_600_000),
      endsAt: null,
    },
  });

  await page.goto("/");
  await expect(page.locator(`a[href="/events/${yesterday.slug}"]`)).toHaveCount(0);
  await expect(page.locator(`a[href="/events/${today.slug}"]`)).toBeVisible();
  await expect(page.locator(`a[href="/events/${tomorrow.slug}"]`)).toBeVisible();

  await page.goto(`/events/${today.slug}`);
  await expect(page.getByRole("button", { name: "Réserver" }).first()).toBeEnabled();
});

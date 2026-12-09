import "dotenv/config";
import { prisma } from "@/lib/db";

async function main() {
  const now = new Date();
  const startsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const salesOpenAt = new Date(now.getTime() - 60 * 60 * 1000);
  const salesCloseAt = new Date(startsAt.getTime() - 60 * 60 * 1000);

  const venue = await prisma.venue.create({
    data: {
      name: "E2E Test Venue",
      addressLine1: "1 Test Avenue",
      city: "Casablanca",
      country: "MA",
      capacity: 100,
    },
  });

  const event = await prisma.event.create({
    data: {
      slug: "e2e-purchase-flow",
      title: "E2E Purchase Flow Event",
      description: "Future event used by the automated purchase-flow test.",
      venueId: venue.id,
      startsAt,
      salesOpenAt,
      salesCloseAt,
      status: "on_sale",
    },
  });

  const category = await prisma.ticketCategory.create({
    data: {
      eventId: event.id,
      name: "General Admission",
      sortOrder: 0,
      isActive: true,
    },
  });

  await prisma.inventory.create({
    data: {
      ticketCategoryId: category.id,
      totalQuantity: 100,
    },
  });

  await prisma.salesPhase.create({
    data: {
      ticketCategoryId: category.id,
      name: "General Admission",
      priceCents: 10000,
      startsAt: salesOpenAt,
      endsAt: salesCloseAt,
      isActive: true,
    },
  });

  console.log(`Seeded ${event.slug}, starts ${startsAt.toISOString()}, sales open.`);
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed the E2E purchase event.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
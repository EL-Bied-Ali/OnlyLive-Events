import "dotenv/config";
import { prisma } from "@/lib/db";
import { assertSafeE2eDatabase } from "./e2eDatabaseSafety";
import { createE2eEventSchedule, E2E_EVENT } from "./e2eFixture";

const safeDatabase = assertSafeE2eDatabase({
  e2eDatabaseUrl: process.env.E2E_DATABASE_URL,
  developmentDatabaseUrl: process.env.DATABASE_URL,
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
});

// The fixture always writes to the database that passed the dedicated E2E
// safety checks, including when this script is launched directly.
process.env.DATABASE_URL = safeDatabase.canonicalUrl;

async function main() {
  const { startsAt, salesOpenAt, salesCloseAt } = createE2eEventSchedule();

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
      slug: E2E_EVENT.slug,
      title: E2E_EVENT.title,
      description: E2E_EVENT.description,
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

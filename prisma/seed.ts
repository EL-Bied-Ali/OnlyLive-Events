import "dotenv/config";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

const adminSeedSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  // Deliberately higher than the customer minimum (10) — this account
  // has super_admin privileges.
  password: z.string().min(16).max(200),
});

async function main() {
  const seedNow = new Date();
  const salesOpenAt = new Date(seedNow.getTime() - 24 * 60 * 60 * 1000);
  const earlyBirdStartsAt = new Date(seedNow.getTime() - 180 * 24 * 60 * 60 * 1000);
  const eventStartsAt = new Date(seedNow.getTime() + 30 * 24 * 60 * 60 * 1000);
  const doorsOpenAt = new Date(eventStartsAt.getTime() - 90 * 60 * 1000);
  const salesCloseAt = new Date(eventStartsAt.getTime() - 60 * 60 * 1000);

  const venue = await prisma.venue.upsert({
    where: { id: "venue-casablanca-arena" },
    update: {},
    create: {
      id: "venue-casablanca-arena",
      name: "Casablanca Arena",
      addressLine1: "Boulevard de la Corniche",
      city: "Casablanca",
      country: "MA",
      capacity: 15000,
    },
  });

  const event = await prisma.event.upsert({
    where: { slug: "tiakola-casablanca-2026" },
    update: {
      coverImageUrl: "/events/tiakola-casablanca-2026/poster.webp",
      startsAt: eventStartsAt,
      doorsOpenAt,
      salesOpenAt,
      salesCloseAt,
    },
    create: {
      slug: "tiakola-casablanca-2026",
      title: "Tiakola — Live à Casablanca",
      description:
        "Tiakola en concert exceptionnel à Casablanca. Une soirée live organisée par OnlyLive.",
      venueId: venue.id,
      startsAt: eventStartsAt,
      doorsOpenAt,
      salesOpenAt,
      salesCloseAt,
      status: "on_sale",
      coverImageUrl: "/events/tiakola-casablanca-2026/poster.webp",
    },
  });

  const categories = [
    { name: "VVIP", sortOrder: 0, totalQuantity: 200, earlyBirdPrice: 250000, phase1Price: 300000 },
    { name: "VIP", sortOrder: 1, totalQuantity: 800, earlyBirdPrice: 120000, phase1Price: 150000 },
    { name: "Gradins", sortOrder: 2, totalQuantity: 3000, earlyBirdPrice: 40000, phase1Price: 50000 },
  ];

  for (const category of categories) {
    const ticketCategory = await prisma.ticketCategory.upsert({
      where: { eventId_name: { eventId: event.id, name: category.name } },
      update: {},
      create: {
        eventId: event.id,
        name: category.name,
        sortOrder: category.sortOrder,
      },
    });

    await prisma.inventory.upsert({
      where: { ticketCategoryId: ticketCategory.id },
      update: {},
      create: {
        ticketCategoryId: ticketCategory.id,
        totalQuantity: category.totalQuantity,
      },
    });

    const existingPhases = await prisma.salesPhase.findMany({ where: { ticketCategoryId: ticketCategory.id } });
    if (existingPhases.length === 0) {
      await prisma.salesPhase.createMany({
        data: [
          {
            ticketCategoryId: ticketCategory.id,
            name: `${category.name} Early Bird`,
            priceCents: category.earlyBirdPrice,
            startsAt: earlyBirdStartsAt,
            endsAt: salesOpenAt,
            sortOrder: 0,
          },
          {
            ticketCategoryId: ticketCategory.id,
            name: `${category.name} Phase 1`,
            priceCents: category.phase1Price,
            startsAt: salesOpenAt,
            endsAt: null,
            sortOrder: 1,
          },
        ],
      });
    } else {
      await prisma.salesPhase.updateMany({
        where: { ticketCategoryId: ticketCategory.id, name: `${category.name} Early Bird` },
        data: { startsAt: earlyBirdStartsAt, endsAt: salesOpenAt },
      });
      await prisma.salesPhase.updateMany({
        where: { ticketCategoryId: ticketCategory.id, name: `${category.name} Phase 1` },
        data: { startsAt: salesOpenAt, endsAt: null },
      });
    }
  }

  // No default admin is ever created silently. An initial admin account
  // is only seeded when ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD are
  // both explicitly provided — see docs/SECURITY.md for the bootstrap
  // and password-rotation procedure. Credentials are never printed.
  const rawEmail = process.env.ADMIN_SEED_EMAIL;
  const rawPassword = process.env.ADMIN_SEED_PASSWORD;

  if (!rawEmail && !rawPassword) {
    console.log("Seed: ADMIN_SEED_EMAIL/ADMIN_SEED_PASSWORD not set — skipping admin user creation.");
  } else {
    const parsed = adminSeedSchema.safeParse({ email: rawEmail, password: rawPassword });
    if (!parsed.success) {
      throw new Error(
        `Invalid ADMIN_SEED_EMAIL/ADMIN_SEED_PASSWORD: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.adminUser.upsert({
      where: { email: parsed.data.email },
      update: { passwordHash },
      create: {
        email: parsed.data.email,
        passwordHash,
        name: "OnlyLive Admin",
        role: "super_admin",
      },
    });
    console.log(`Seed: admin user ensured (${parsed.data.email}). Credentials are not printed.`);
  }

  console.log("Seed complete:");
  console.log(`  Event: ${event.title} (${event.slug})`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

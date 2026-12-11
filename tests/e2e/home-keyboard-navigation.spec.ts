import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { prisma } from "@/lib/db";

test("homepage event cards follow their visual order when navigating by keyboard", async ({ page }) => {
  const venue = await prisma.venue.create({
    data: { name: "Keyboard Test Venue", addressLine1: "1 Test Avenue", city: "Casablanca" },
  });
  const firstStartsAt = new Date("2099-12-30T19:00:00.000Z");
  const secondStartsAt = new Date("2099-12-31T19:00:00.000Z");
  const firstEvent = await prisma.event.create({
    data: {
      slug: `keyboard-first-${crypto.randomUUID()}`,
      title: "Keyboard First Event",
      description: "First event for keyboard navigation.",
      venueId: venue.id,
      startsAt: firstStartsAt,
      salesOpenAt: new Date("2099-12-01T00:00:00.000Z"),
      salesCloseAt: new Date("2099-12-30T18:00:00.000Z"),
      status: "published",
    },
  });
  const secondEvent = await prisma.event.create({
    data: {
      slug: `keyboard-second-${crypto.randomUUID()}`,
      title: "Keyboard Second Event",
      description: "Second event for keyboard navigation.",
      venueId: venue.id,
      startsAt: secondStartsAt,
      salesOpenAt: new Date("2099-12-01T00:00:00.000Z"),
      salesCloseAt: new Date("2099-12-31T18:00:00.000Z"),
      status: "published",
    },
  });

  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto("/");

      const firstLink = page.locator(`a[href="/events/${firstEvent.slug}"]`);
      const secondLink = page.locator(`a[href="/events/${secondEvent.slug}"]`);
      await expect(firstLink).toBeVisible();
      await expect(secondLink).toBeVisible();

      await firstLink.focus();
      await page.keyboard.press("Tab");
      await expect(secondLink).toBeFocused();
      await expect(secondLink).toHaveCSS("outline-width", "3px");

      await page.keyboard.press("Shift+Tab");
      await expect(firstLink).toBeFocused();
      await expect(firstLink).toHaveCSS("outline-width", "3px");

      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { name: secondEvent.title })).toBeVisible();
    }
  } finally {
    await prisma.event.deleteMany({ where: { id: { in: [firstEvent.id, secondEvent.id] } } });
    await prisma.venue.delete({ where: { id: venue.id } });
  }
});

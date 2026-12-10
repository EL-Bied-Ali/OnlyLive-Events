import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import crypto from "node:crypto";
import { prisma } from "../../lib/db";

test("home keyboard navigation follows the visual event order at mobile and desktop widths", async ({ page }) => {
  const venue = await prisma.venue.create({
    data: { name: "Keyboard Test Venue", addressLine1: "1 Test Avenue", city: "Casablanca" },
  });
  const firstStartsAt = new Date(Date.now() + 2 * 86_400_000);
  const secondStartsAt = new Date(Date.now() + 3 * 86_400_000);
  const firstEvent = await prisma.event.create({
    data: {
      slug: `keyboard-first-${crypto.randomUUID()}`,
      title: "Keyboard First Event",
      description: "First event for keyboard navigation.",
      venueId: venue.id,
      startsAt: firstStartsAt,
      salesOpenAt: new Date(Date.now() - 86_400_000),
      salesCloseAt: new Date(firstStartsAt.getTime() - 60_000),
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
      salesOpenAt: new Date(Date.now() - 86_400_000),
      salesCloseAt: new Date(secondStartsAt.getTime() - 60_000),
      status: "published",
    },
  });

  try {
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 1366, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");

      const navigation = page.getByRole("navigation", { name: "Navigation principale" });
      const eventsNavigationLink = navigation.getByRole("link", { name: "Événements" });
      const ticketsLink = navigation.getByRole("link", { name: "Mes billets" });
      const loginLink = navigation.getByRole("link", { name: "Se connecter" });
      const firstLink = page.locator(`a[href="/events/${firstEvent.slug}"]`);
      const secondLink = page.locator(`a[href="/events/${secondEvent.slug}"]`);
      await expect(navigation).toHaveCount(1);
      await expect(eventsNavigationLink).toHaveCount(1);
      await expect(ticketsLink).toHaveCount(1);
      await expect(loginLink).toBeVisible();
      await expect(firstLink).toHaveCount(1);
      await expect(secondLink).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

      await page.keyboard.press("Tab");
      await expect(eventsNavigationLink).toBeFocused();
      await expect(eventsNavigationLink).toHaveCSS("outline-style", "solid");
      await expect(eventsNavigationLink).toHaveCSS("outline-width", "3px");

      await page.keyboard.press("Tab");
      await expect(ticketsLink).toBeFocused();
      await expect(ticketsLink).toHaveCSS("outline-style", "solid");
      await expect(ticketsLink).toHaveCSS("outline-width", "3px");

      await page.keyboard.press("Tab");
      await expect(loginLink).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(firstLink).toBeFocused();
      await expect(firstLink).toHaveCSS("outline-style", "solid");
      await expect(firstLink).toHaveCSS("outline-width", "3px");
      await page.keyboard.press("Tab");
      await expect(secondLink).toBeFocused();
      await expect(secondLink).toHaveCSS("outline-style", "solid");
      await expect(secondLink).toHaveCSS("outline-width", "3px");
      await page.keyboard.press("Shift+Tab");
      await expect(firstLink).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(secondLink).toBeFocused();

      const captureDirectory = process.env.ONLYLIVE_CAPTURE_DIR;
      if (captureDirectory) {
        await mkdir(captureDirectory, { recursive: true });
        await page.screenshot({
          path: join(captureDirectory, `home-keyboard-${viewport.width}.png`),
          fullPage: true,
        });
      }

      await page.keyboard.press("Enter");
      await page.waitForURL(new RegExp(`/events/${secondEvent.slug}$`));
      await expect(page.getByRole("heading", { name: secondEvent.title })).toBeVisible();

      await page.goto("/");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
      await page.keyboard.press("Tab");
      await expect(eventsNavigationLink).toBeFocused();
    }
  } finally {
    await prisma.event.deleteMany({ where: { id: { in: [firstEvent.id, secondEvent.id] } } });
    await prisma.venue.delete({ where: { id: venue.id } });
  }
});

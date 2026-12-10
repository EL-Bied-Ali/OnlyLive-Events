import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { E2E_EVENT } from "../../scripts/e2eFixture";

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

/**
 * End-to-end happy path: register -> browse the seeded event -> reserve a
 * ticket -> checkout -> simulate a successful fake payment -> land on a
 * paid order with a ticket page rendering a QR code.
 *
 * The E2E preparation script creates a future purchase event in the
 * isolated Playwright database before this test runs.
 */
test("customer can browse, reserve, pay, and receive a ticket", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const uniqueSuffix = Date.now();
  const email = `e2e-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await page.getByRole("link", { name: E2E_EVENT.title }).click();
  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(new RegExp(`/login\\?callbackUrl=%2Fevents%2F${E2E_EVENT.slug}$`));
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.waitForURL(new RegExp(`/register\\?callbackUrl=%2Fevents%2F${E2E_EVENT.slug}$`));
  await page.getByPlaceholder("Nom").fill("E2E Test Buyer");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Mot de passe/).fill(password);
  await page.getByPlaceholder(/Téléphone/).fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  await expect(page.getByRole("button", { name: "Réserver" }).first()).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(navigation).toHaveCount(1);
  await expect(navigation.getByRole("link", { name: "Événements" })).toHaveAttribute("href", "/");
  await expect(navigation.getByRole("link", { name: "Mes billets" })).toHaveAttribute("href", "/orders");
  await expect(navigation.getByText("Connecté")).toBeVisible();
  await expect(navigation.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await expect(page.getByText(/expire dans/)).toBeVisible();

  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);

  await expect(page.getByText("Payée")).toBeVisible();

  await page.getByRole("link", { name: "Voir le billet" }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expect(page.getByText("Valide")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-orders-375.png");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL(/\/login\?callbackUrl=%2Forders$/);
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByRole("navigation", { name: "Navigation principale" }).getByText("Connecté")).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir le QR code" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-orders-375.png");
  await page.getByRole("link", { name: "Voir le QR code" }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-ticket-qr-375.png");

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/orders");
  await expect(page.getByRole("link", { name: "Voir le QR code" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-orders-1366.png");
  await page.getByRole("link", { name: "Voir le QR code" }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-ticket-qr-1366.png");

  await page.context().clearCookies();
  await page.setViewportSize({ width: 375, height: 812 });
  const secondEmail = `e2e-empty-${uniqueSuffix}@test.onlylive.ma`;
  await page.goto("/register");
  await page.getByPlaceholder("Nom").fill("E2E Empty Buyer");
  await page.getByPlaceholder("Email").fill(secondEmail);
  await page.getByPlaceholder(/Mot de passe/).fill(password);
  await page.getByPlaceholder(/Téléphone/).fill("0612345679");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("/");
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByText("Vous n'avez pas encore de billets.")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await capture(page, "customer-empty-orders-390.png");
});

test("a refused payment can be followed by a new successful purchase", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const uniqueSuffix = Date.now();
  const email = `e2e-refused-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/register");
  await page.getByPlaceholder("Nom").fill("E2E Refused Buyer");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Mot de passe/).fill(password);
  await page.getByPlaceholder(/Téléphone/).fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("/");

  await page.getByRole("link", { name: E2E_EVENT.title }).click();
  await page.waitForURL(/\/events\//);
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement échoué" }).click();
  await page.waitForURL(/\/orders\//);

  const failedOrderUrl = page.url();
  await expect(page.getByRole("heading", { name: "Paiement refusé" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Retour à l'événement" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir le billet" })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await capture(page, "payment-refused-390.png");

  await page.getByRole("link", { name: "Retour à l'événement" }).click();
  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);

  const successfulOrderUrl = page.url();
  await expect(page.getByText("Payée")).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir le billet" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await capture(page, "payment-retried-1366.png");

  await page.goto(failedOrderUrl);
  await expect(page.getByText("Paiement échoué")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paiement refusé" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir le billet" })).toHaveCount(0);

  await page.goto(successfulOrderUrl);
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByRole("link", { name: "Voir le QR code" })).toHaveCount(1);

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("/");
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByRole("link", { name: "Voir le QR code" })).toHaveCount(1);
});

test("customer can follow the registration-to-ticket journey on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const email = `e2e-desktop-${Date.now()}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await page.getByRole("link", { name: E2E_EVENT.title }).click();
  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(new RegExp(`/login\\?callbackUrl=%2Fevents%2F${E2E_EVENT.slug}$`));
  await page.getByRole("link", { name: "Créer un compte" }).click();
  await page.waitForURL(new RegExp(`/register\\?callbackUrl=%2Fevents%2F${E2E_EVENT.slug}$`));
  await page.getByPlaceholder("Nom").fill("E2E Desktop Buyer");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Mot de passe/).fill(password);
  await page.getByPlaceholder(/Téléphone/).fill("0612345680");
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  const navigation = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(navigation).toHaveCount(1);
  await expect(navigation.getByText("Connecté")).toBeVisible();
  await expect(page.getByRole("button", { name: "Réserver" }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await expect(navigation).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Voir le billet" }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL("/orders");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
  await page.getByRole("link", { name: "Mes billets" }).click();
  await page.waitForURL(/\/login\?callbackUrl=%2Forders$/);
});

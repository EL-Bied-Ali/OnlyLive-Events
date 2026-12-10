import { test, expect } from "@playwright/test";
import { E2E_EVENT } from "../../scripts/e2eFixture";

/**
 * End-to-end happy path: register -> browse the seeded event -> reserve a
 * ticket -> checkout -> simulate a successful fake payment -> land on a
 * paid order with a ticket page rendering a QR code.
 *
 * The E2E preparation script creates a future purchase event in the
 * isolated Playwright database before this test runs.
 */
test("customer can browse, reserve, pay, and receive a ticket", async ({ page }) => {
  const uniqueSuffix = Date.now();
  const email = `e2e-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/register");
  await page.getByPlaceholder("Nom").fill("E2E Test Buyer");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder(/Mot de passe/).fill(password);
  await page.getByPlaceholder(/Téléphone/).fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await page.waitForURL("/");

  await page.getByRole("link", { name: E2E_EVENT.title }).click();
  await page.waitForURL(/\/events\//);

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);

  await expect(page.getByText(/expire dans/)).toBeVisible();

  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);

  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);

  await expect(page.getByText("Payée")).toBeVisible();

  await page.getByRole("link", { name: "Voir le billet" }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expect(page.getByText("Valide")).toBeVisible();
});

test("a refused payment can be followed by a new successful purchase", async ({ page }) => {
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

  await page.getByRole("link", { name: "Retour à l'événement" }).click();
  await page.waitForURL(new RegExp(`/events/${E2E_EVENT.slug}$`));
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await page.getByRole("button", { name: "Payer" }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);

  const successfulOrderUrl = page.url();
  await expect(page.getByText("Payée")).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir le billet" })).toHaveCount(1);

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

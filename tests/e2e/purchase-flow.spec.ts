import { test, expect } from "@playwright/test";

/**
 * End-to-end happy path: register -> browse the seeded event -> reserve a
 * ticket -> checkout -> simulate a successful fake payment -> land on a
 * paid order with a ticket page rendering a QR code.
 *
 * Runs against the dev database (see playwright.config.ts's webServer) —
 * `npm run seed` must have populated the Tiakola event beforehand, which
 * `npm run test:e2e` assumes has already been done in this environment.
 */
test("customer can browse, reserve, pay, and receive a ticket", async ({ page }) => {
  const uniqueSuffix = Date.now();
  const email = `e2e-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/register");
  await page.getByLabel("Nom").fill("E2E Test Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await page.waitForURL("/");

  await page.getByRole("link", { name: /Tiakola/ }).click();
  await page.waitForURL(/\/events\//);

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);

  await expect(page.getByRole("list", { name: "Progression de la commande" })).toBeVisible();
  await expect(page.getByText(/Billets réservés encore/)).toBeVisible();
  await expect(page.getByText(/revenez ici pour la confirmation/i)).toBeVisible();

  await page.getByRole("button", { name: /Continuer vers le paiement sécurisé/ }).click();
  await page.waitForURL(/\/pay\/fake\//);

  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);

  await expect(page.getByRole("heading", { name: "Paiement confirmé" })).toBeVisible();
  await expect(page.getByText(/vos billets sont disponibles/i)).toBeVisible();

  await page.getByRole("link", { name: /Voir le billet/ }).click();
  await page.waitForURL(/\/tickets\//);
  await expect(page.getByAltText("QR code du billet")).toBeVisible();
  await expect(page.getByText("Billet valide")).toBeVisible();
});

test("customer can make a new purchase after a refused payment", async ({ page }) => {
  const uniqueSuffix = Date.now();
  const email = `e2e-refused-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/register");
  await page.getByLabel("Nom").fill("E2E Refused Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("/");

  await page.getByRole("link", { name: /Tiakola/ }).click();
  await page.waitForURL(/\/events\//);
  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await page.getByRole("button", { name: /Continuer vers le paiement sécurisé/ }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement échoué" }).click();
  await page.waitForURL(/\/orders\//);

  const failedOrderUrl = page.url();
  await expect(page.getByRole("heading", { name: "Paiement refusé" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir le billet/ })).toHaveCount(0);
  const returnToEvent = page.getByRole("link", { name: "Retour à l’événement" });
  await expect(returnToEvent).toBeVisible();
  await returnToEvent.click();
  await page.waitForURL(/\/events\//);

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await page.waitForURL(/\/checkout\/hold\//);
  await page.getByRole("button", { name: /Continuer vers le paiement sécurisé/ }).click();
  await page.waitForURL(/\/pay\/fake\//);
  await page.getByRole("button", { name: "Simuler un paiement réussi" }).click();
  await page.waitForURL(/\/orders\//);

  const successfulOrderUrl = page.url();
  await expect(page.getByRole("heading", { name: "Paiement confirmé" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir le billet/ })).toHaveCount(1);

  await page.goto(failedOrderUrl);
  await expect(page.getByRole("heading", { name: "Paiement refusé" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir le billet/ })).toHaveCount(0);

  await page.goto(successfulOrderUrl);
  await expect(page.getByRole("heading", { name: "Paiement confirmé" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Voir le billet/ })).toHaveCount(1);
});


test("account creation preserves the event return path", async ({ page }) => {
  const uniqueSuffix = Date.now();
  const email = `e2e-return-${uniqueSuffix}@test.onlylive.ma`;
  const password = "E2ETestPassword123!";

  await page.goto("/");
  await page.getByRole("link", { name: /Tiakola/ }).click();
  await page.waitForURL(/\/events\//);
  const eventUrl = page.url();

  await page.getByRole("button", { name: "Réserver" }).first().click();
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);

  await page.getByRole("link", { name: "Créer un compte" }).click();
  await expect(page).toHaveURL(/\/register\?callbackUrl=/);

  await page.getByLabel("Nom").fill("E2E Return Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();

  await expect(page).toHaveURL((url) => url.origin + url.pathname === eventUrl);
  await expect(page.getByRole("heading", { name: /Tiakola/ })).toBeVisible();
});

test("registration and login return to allowed customer pages", async ({ page }) => {
  const suffix = Date.now();
  const email = `e2e-callback-${suffix}@test.onlylive.ma`;
  const password = "E2ECallbackPassword123!";

  await page.goto("/register?callbackUrl=%2Fmes-billets");
  await page.getByLabel("Nom").fill("E2E Callback Buyer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Téléphone").fill("0612345678");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/mes-billets$/);

  await page.getByRole("button", { name: "Déconnexion" }).click();
  await page.waitForURL("/");

  await page.goto("/login?callbackUrl=%2Fmes-commandes");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/mes-commandes$/);
});

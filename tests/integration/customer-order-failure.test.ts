import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerForPage: vi.fn(),
}));

vi.mock("@/lib/auth/customer", () => ({
  requireCustomerForPage: mocks.requireCustomerForPage,
}));

import OrderPage from "@/app/(customer)/orders/[orderId]/page";
import { prisma } from "@/lib/db";
import { createTestEvent, createTestUser } from "../helpers/fixtures";

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node && typeof node === "object" && "props" in node) {
    return collectText((node as { props: { children?: unknown } }).props.children);
  }
  return "";
}

function collectLinks(node: unknown): Array<{ href: string; text: string }> {
  if (Array.isArray(node)) return node.flatMap(collectLinks);
  if (!node || typeof node !== "object" || !("props" in node)) return [];

  const props = (node as { props: { href?: unknown; children?: unknown } }).props;
  const current = typeof props.href === "string" ? [{ href: props.href, text: collectText(props.children) }] : [];
  return [...current, ...collectLinks(props.children)];
}

async function createOrder(input: { userId: string; eventId: string; status: "failed" | "pending_payment" }) {
  const order = await prisma.order.create({
    data: {
      orderNumber: `TEST-${crypto.randomUUID()}`,
      userId: input.userId,
      eventId: input.eventId,
      status: input.status,
      totalAmountCents: 10000,
    },
  });
  await prisma.payment.create({
    data: {
      orderId: order.id,
      provider: "fake",
      status: input.status === "failed" ? "failed" : "pending",
      amountCents: 10000,
      idempotencyKey: crypto.randomUUID(),
    },
  });
  return order;
}

describe("failed customer payments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("explains a refusal and links back to an accessible event", async () => {
    const customer = await createTestUser("failed-payment-owner");
    const { event } = await createTestEvent({ title: "Événement accessible", status: "on_sale" });
    const order = await createOrder({ userId: customer.id, eventId: event.id, status: "failed" });
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const page = await OrderPage({ params: Promise.resolve({ orderId: order.id }) });

    expect(collectText(page)).toContain("Paiement refusé");
    expect(collectText(page)).toContain("Aucun billet n'a été émis pour cette commande.");
    expect(collectLinks(page)).toContainEqual({
      href: `/events/${event.slug}`,
      text: "Retour à l'événement",
    });
  });

  it("links to the event catalogue when the event page is unavailable", async () => {
    const customer = await createTestUser("failed-payment-draft");
    const { event } = await createTestEvent({ title: "Événement brouillon", status: "draft" });
    const order = await createOrder({ userId: customer.id, eventId: event.id, status: "failed" });
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const page = await OrderPage({ params: Promise.resolve({ orderId: order.id }) });

    expect(collectLinks(page)).toContainEqual({ href: "/", text: "Voir les événements" });
  });

  it("does not offer a return action while payment is pending", async () => {
    const customer = await createTestUser("pending-payment-owner");
    const { event } = await createTestEvent({ title: "Paiement en cours", status: "on_sale" });
    const order = await createOrder({ userId: customer.id, eventId: event.id, status: "pending_payment" });
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const page = await OrderPage({ params: Promise.resolve({ orderId: order.id }) });
    const links = collectLinks(page);

    expect(collectText(page)).not.toContain("Paiement refusé");
    expect(links.some(({ href }) => href.startsWith("/events/") || href === "/")).toBe(false);
  });
});

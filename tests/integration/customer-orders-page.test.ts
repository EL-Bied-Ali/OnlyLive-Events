import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerForPage: vi.fn(),
}));

vi.mock("@/lib/auth/customer", () => ({
  requireCustomerForPage: mocks.requireCustomerForPage,
}));

import CustomerOrdersPage from "@/app/(customer)/orders/page";
import OrderPage from "@/app/(customer)/orders/[orderId]/page";
import { CustomerNavigation } from "@/components/customer-navigation";
import { prisma } from "@/lib/db";
import { generateValidationToken } from "@/lib/tickets";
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
  if ("type" in node && node.type === CustomerNavigation) return collectLinks(CustomerNavigation());

  const props = (node as { props: { href?: unknown; children?: unknown } }).props;
  const current = typeof props.href === "string" ? [{ href: props.href, text: collectText(props.children) }] : [];
  return [...current, ...collectLinks(props.children)];
}

async function createOrderWithTicket(input: {
  userId: string;
  eventId: string;
  createdAt: Date;
  ticketStatus?: "valid" | "used" | "cancelled";
}) {
  const category = await prisma.ticketCategory.create({
    data: { eventId: input.eventId, name: "Admission générale" },
  });
  const phase = await prisma.salesPhase.create({
    data: {
      ticketCategoryId: category.id,
      name: "Phase de test",
      priceCents: 10000,
      startsAt: new Date("2024-01-01T00:00:00.000Z"),
    },
  });
  const order = await prisma.order.create({
    data: {
      orderNumber: `TEST-${crypto.randomUUID()}`,
      userId: input.userId,
      eventId: input.eventId,
      status: "paid",
      totalAmountCents: 10000,
      createdAt: input.createdAt,
    },
  });
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      ticketCategoryId: category.id,
      salesPhaseId: phase.id,
      quantity: 1,
      unitPriceCents: 10000,
    },
  });
  const ticket = await prisma.ticket.create({
    data: {
      orderItemId: item.id,
      eventId: input.eventId,
      ticketCategoryId: category.id,
      validationToken: generateValidationToken(),
      status: input.ticketStatus ?? "valid",
    },
  });

  return { order, ticket };
}

describe("customer orders page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists recent and historical tickets for the signed-in customer only", async () => {
    const customer = await createTestUser("orders-owner");
    const otherCustomer = await createTestUser("orders-other");
    const { event: recentEvent } = await createTestEvent({ title: "Concert récent" });
    const { event: historicalEvent } = await createTestEvent({
      title: "Concert ancien",
      startsAt: new Date("2024-03-20T19:00:00.000Z"),
      status: "closed",
    });
    const { event: privateEvent } = await createTestEvent({ title: "Billets d'un autre compte" });
    const recent = await createOrderWithTicket({
      userId: customer.id,
      eventId: recentEvent.id,
      createdAt: new Date(),
    });
    const historical = await createOrderWithTicket({
      userId: customer.id,
      eventId: historicalEvent.id,
      createdAt: new Date("2024-03-20T18:00:00.000Z"),
      ticketStatus: "used",
    });
    const privateOrder = await createOrderWithTicket({
      userId: otherCustomer.id,
      eventId: privateEvent.id,
      createdAt: new Date(),
    });
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const page = await CustomerOrdersPage();
    const content = collectText(page);
    const links = collectLinks(page);

    expect(mocks.requireCustomerForPage).toHaveBeenCalledWith("/orders");
    expect(content).toContain("Concert récent");
    expect(content).toContain("Concert ancien");
    expect(content).toContain("Payée");
    expect(content).toContain("Utilisé");
    expect(content).not.toContain("Billets d'un autre compte");
    expect(links).toContainEqual({
      href: `/orders/${recent.order.id}/tickets/${recent.ticket.id}`,
      text: "Voir le QR code",
    });
    expect(links).toContainEqual({
      href: `/orders/${historical.order.id}/tickets/${historical.ticket.id}`,
      text: "Voir le QR code",
    });
    expect(links.some(({ href }) => href.includes(privateOrder.order.id))).toBe(false);

    const detailPage = await OrderPage({ params: Promise.resolve({ orderId: recent.order.id }) });
    expect(collectLinks(detailPage)).toContainEqual({ href: "/orders", text: "Mes billets" });
  });

  it("shows an empty state when the customer has no tickets", async () => {
    const customer = await createTestUser("orders-empty");
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const page = await CustomerOrdersPage();

    expect(collectText(page)).toContain("Vous n'avez pas encore de billets.");
    expect(collectLinks(page)).toContainEqual({ href: "/", text: "Événements" });
    expect(collectLinks(page).some(({ href }) => href.includes("/tickets/"))).toBe(false);
  });
});

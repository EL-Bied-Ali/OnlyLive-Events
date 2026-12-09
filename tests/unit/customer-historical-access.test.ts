import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderFindUnique: vi.fn(),
  ticketFindUnique: vi.fn(),
  requireCustomerForPage: vi.fn(),
  renderTicketQrDataUrl: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    order: { findUnique: mocks.orderFindUnique },
    ticket: { findUnique: mocks.ticketFindUnique },
  },
}));
vi.mock("@/lib/auth/customer", () => ({ requireCustomerForPage: mocks.requireCustomerForPage }));
vi.mock("@/lib/tickets", () => ({ renderTicketQrDataUrl: mocks.renderTicketQrDataUrl }));

import OrderPage from "@/app/(customer)/orders/[orderId]/page";
import TicketPage from "@/app/(customer)/orders/[orderId]/tickets/[ticketId]/page";

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node && typeof node === "object" && "props" in node) {
    return collectText((node as { props: { children?: unknown } }).props.children);
  }
  return "";
}

describe("historical customer access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireCustomerForPage.mockResolvedValue({ id: "customer-1" });
    mocks.renderTicketQrDataUrl.mockResolvedValue("data:image/png;base64,fixture");
  });

  it("keeps an owner's order page available after the event has ended", async () => {
    mocks.orderFindUnique.mockResolvedValue({
      id: "order-1",
      orderNumber: "OL-OLD-001",
      status: "paid",
      currency: "MAD",
      userId: "customer-1",
      event: { title: "Ancien concert", startsAt: new Date("2024-03-20T00:00:00.000Z") },
      items: [
        {
          id: "item-1",
          quantity: 1,
          unitPriceCents: 10000,
          ticketCategory: { name: "VIP" },
          tickets: [{ id: "ticket-1" }],
        },
      ],
    });

    const page = await OrderPage({ params: Promise.resolve({ orderId: "order-1" }) });

    expect(mocks.orderFindUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "order-1" } }));
    expect(collectText(page)).toContain("Ancien concert");
    expect(collectText(page)).toContain("Voir le billet");
  });

  it("keeps an owner's historical ticket and QR page available", async () => {
    mocks.ticketFindUnique.mockResolvedValue({
      id: "ticket-1",
      validationToken: "ticket-token-fixture",
      status: "valid",
      event: {
        title: "Ancien concert",
        startsAt: new Date("2024-03-20T00:00:00.000Z"),
        venue: { name: "Ancienne salle", city: "Casablanca" },
      },
      ticketCategory: { name: "VIP" },
      orderItem: { order: { id: "order-1", userId: "customer-1" } },
    });

    const page = await TicketPage({
      params: Promise.resolve({ orderId: "order-1", ticketId: "ticket-1" }),
    });

    expect(mocks.ticketFindUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "ticket-1" } }));
    expect(mocks.renderTicketQrDataUrl).toHaveBeenCalledWith("ticket-token-fixture");
    expect(collectText(page)).toContain("Ancien concert");
    expect(collectText(page)).toContain("Ancienne salle");
  });
});

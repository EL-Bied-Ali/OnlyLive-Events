import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerForPage: vi.fn(),
}));

vi.mock("@/lib/auth/customer", () => ({
  requireCustomerForPage: mocks.requireCustomerForPage,
}));

import TicketPage from "@/app/(customer)/orders/[orderId]/tickets/[ticketId]/page";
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

function collectImageSources(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(collectImageSources);
  if (!node || typeof node !== "object" || !("props" in node)) return [];

  const props = (node as { props: { src?: unknown; children?: unknown } }).props;
  return [
    ...(typeof props.src === "string" ? [props.src] : []),
    ...collectImageSources(props.children),
  ];
}

describe("historical customer ticket access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the owner's ticket and QR code after the event has ended", async () => {
    const { event, venue } = await createTestEvent({
      title: "Ancien concert",
      startsAt: new Date("2024-03-20T19:00:00.000Z"),
      status: "closed",
    });
    const customer = await createTestUser("historical-ticket-owner");
    mocks.requireCustomerForPage.mockResolvedValue({ id: customer.id });

    const category = await prisma.ticketCategory.create({
      data: { eventId: event.id, name: "VIP" },
    });
    const phase = await prisma.salesPhase.create({
      data: {
        ticketCategoryId: category.id,
        name: "Phase historique",
        priceCents: 10000,
        startsAt: new Date("2024-01-01T00:00:00.000Z"),
      },
    });
    const order = await prisma.order.create({
      data: {
        orderNumber: `TEST-${crypto.randomUUID()}`,
        userId: customer.id,
        eventId: event.id,
        status: "paid",
        totalAmountCents: 10000,
      },
    });
    const orderItem = await prisma.orderItem.create({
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
        orderItemId: orderItem.id,
        eventId: event.id,
        ticketCategoryId: category.id,
        validationToken: generateValidationToken(),
        status: "valid",
        attendeeName: "Participant Test",
      },
    });

    const page = await TicketPage({
      params: Promise.resolve({ orderId: order.id, ticketId: ticket.id }),
    });
    const content = collectText(page).replace(/\s+/g, " ").replace(/\s+,/g, ",");

    expect(mocks.requireCustomerForPage).toHaveBeenCalledWith(`/orders/${order.id}/tickets/${ticket.id}`);
    expect(content).toContain("Ancien concert");
    expect(content).toContain(`${venue.name}, ${venue.city}`);
    expect(collectImageSources(page)).toEqual([expect.stringMatching(/^data:image\/png;base64,/) ]);
  });
});

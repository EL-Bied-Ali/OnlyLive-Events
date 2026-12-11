import { describe, expect, it } from "vitest";
import {
  clampRequestedTicketQuantity,
  parseRequestedTicketSelection,
} from "@/lib/tickets/selection";

describe("parseRequestedTicketSelection", () => {
  it("accepts one valid category, phase, and quantity", () => {
    expect(parseRequestedTicketSelection({
      ticketCategoryId: "550e8400-e29b-41d4-a716-446655440000",
      salesPhaseId: "550e8400-e29b-41d4-a716-446655440001",
      quantity: "3",
    })).toEqual({
      ticketCategoryId: "550e8400-e29b-41d4-a716-446655440000",
      salesPhaseId: "550e8400-e29b-41d4-a716-446655440001",
      quantity: 3,
    });
  });

  it.each([
    { ticketCategoryId: ["550e8400-e29b-41d4-a716-446655440000", "550e8400-e29b-41d4-a716-446655440002"], salesPhaseId: "550e8400-e29b-41d4-a716-446655440001", quantity: "2" },
    { ticketCategoryId: "invalid", salesPhaseId: "550e8400-e29b-41d4-a716-446655440001", quantity: "2" },
    { ticketCategoryId: "550e8400-e29b-41d4-a716-446655440000", salesPhaseId: "550e8400-e29b-41d4-a716-446655440001", quantity: "0" },
    { ticketCategoryId: "550e8400-e29b-41d4-a716-446655440000", salesPhaseId: "550e8400-e29b-41d4-a716-446655440001", quantity: "1001" },
  ])("rejects invalid or repeated selection parameters", (searchParams) => {
    expect(parseRequestedTicketSelection(searchParams)).toBeNull();
  });
});

describe("clampRequestedTicketQuantity", () => {
  it("keeps the requested quantity when it is available", () => {
    expect(clampRequestedTicketQuantity(2, 5, 4)).toBe(2);
  });

  it("limits the quantity to current stock and the per-order maximum", () => {
    expect(clampRequestedTicketQuantity(8, 3, 5)).toBe(3);
    expect(clampRequestedTicketQuantity(8, 9, 5)).toBe(5);
  });
});

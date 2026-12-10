import { describe, expect, it } from "vitest";
import { getSafeCustomerCallbackUrl } from "@/lib/auth/customerCallbackUrl";

describe("getSafeCustomerCallbackUrl", () => {
  it.each([
    "https://evil.example/mes-billets",
    "//evil.example/mes-billets",
    "javascript:alert(1)",
    "/admin",
    "/\\evil.example/mes-billets",
    "/orders/../admin",
  ])("falls back to the home page for unsafe destination %s", (callbackUrl) => {
    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe("/");
  });

  it.each([
    ["/", "/"],
    ["/events/concert-casablanca", "/events/concert-casablanca"],
    ["/checkout/hold/hold_123", "/checkout/hold/hold_123"],
    ["/pay/fake/payment-123", "/pay/fake/payment-123"],
    ["/mes-billets", "/mes-billets"],
    ["/mes-commandes", "/mes-commandes"],
    ["/mon-compte", "/mon-compte"],
    ["/orders/order_123", "/orders/order_123"],
    ["/orders/order_123/tickets/ticket_456", "/orders/order_123/tickets/ticket_456"],
    ["/mes-billets?tab=past", "/mes-billets"],
  ])("accepts the customer destination %s", (callbackUrl, expected) => {
    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe(expected);
  });

  it("preserves a validated event ticket selection and tickets anchor", () => {
    const callbackUrl =
      "/events/concert-casablanca?ticketCategoryId=550e8400-e29b-41d4-a716-446655440000&salesPhaseId=550e8400-e29b-41d4-a716-446655440001&quantity=3&utm_source=mail#tickets";

    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe(
      "/events/concert-casablanca?ticketCategoryId=550e8400-e29b-41d4-a716-446655440000&salesPhaseId=550e8400-e29b-41d4-a716-446655440001&quantity=3#tickets",
    );
  });

  it.each([
    "/events/concert?ticketCategoryId=bad&salesPhaseId=550e8400-e29b-41d4-a716-446655440001&quantity=2#tickets",
    "/events/concert?ticketCategoryId=550e8400-e29b-41d4-a716-446655440000&salesPhaseId=550e8400-e29b-41d4-a716-446655440001&quantity=0#tickets",
    "/events/concert?ticketCategoryId=550e8400-e29b-41d4-a716-446655440000&ticketCategoryId=550e8400-e29b-41d4-a716-446655440002&salesPhaseId=550e8400-e29b-41d4-a716-446655440001&quantity=2#tickets",
  ])("drops invalid event selection parameters from %s", (callbackUrl) => {
    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe("/events/concert#tickets");
  });
});

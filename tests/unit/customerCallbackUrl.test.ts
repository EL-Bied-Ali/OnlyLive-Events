import { describe, expect, it } from "vitest";
import { getSafeCustomerCallbackUrl } from "@/lib/auth/customerCallbackUrl";

describe("getSafeCustomerCallbackUrl", () => {
  it.each([
    "https://evil.example/orders",
    "//evil.example/orders",
    "javascript:alert(1)",
    "/admin",
    "/\\evil.example/orders",
  ])("falls back to the home page for unsafe destination %s", (callbackUrl) => {
    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe("/");
  });

  it.each([
    ["/", "/"],
    ["/events/concert-casablanca", "/events/concert-casablanca"],
    ["/checkout/hold/hold_123", "/checkout/hold/hold_123"],
    ["/pay/fake/payment-123", "/pay/fake/payment-123"],
    ["/orders", "/orders"],
    ["/orders/order_123", "/orders/order_123"],
    ["/orders/order_123/tickets/ticket_456", "/orders/order_123/tickets/ticket_456"],
    ["/orders?source=home", "/orders"],
  ])("accepts the customer destination %s", (callbackUrl, expected) => {
    expect(getSafeCustomerCallbackUrl(callbackUrl)).toBe(expected);
  });
});

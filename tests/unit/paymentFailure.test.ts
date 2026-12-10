import { describe, expect, it } from "vitest";
import { hasConfirmedCharipayPaymentFailure } from "@/lib/orders/paymentFailure";

describe("hasConfirmedCharipayPaymentFailure", () => {
  it("recognizes a definitive ChariPay failure recorded by checkout", () => {
    expect(hasConfirmedCharipayPaymentFailure([{
      provider: "charipay",
      status: "failed",
    }])).toBe(true);
  });

  const unresolvedPaymentCases: { payments: { provider: string; status: string }[] }[] = [
    { payments: [{ provider: "charipay", status: "pending" }] },
    { payments: [{ provider: "charipay", status: "awaiting_payment" }] },
    { payments: [{ provider: "charipay", status: "paid" }] },
    { payments: [{ provider: "other", status: "failed" }] },
    { payments: [] },
  ];

  it.each(unresolvedPaymentCases)("does not treat an unresolved or unrelated payment as a provider refusal", ({ payments }) => {
    expect(hasConfirmedCharipayPaymentFailure(payments)).toBe(false);
  });
});

interface PaymentFailureEvidence {
  provider: string;
  status: string;
}

export function hasConfirmedCharipayPaymentFailure(payments: PaymentFailureEvidence[]): boolean {
  return payments.some(
    (payment) => ["charipay", "fake"].includes(payment.provider) && payment.status === "failed",
  );
}

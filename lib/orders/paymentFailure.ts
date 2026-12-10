interface PaymentFailureEvidence {
  provider: string;
  status: string;
}

export function hasConfirmedCharipayPaymentFailure(payments: PaymentFailureEvidence[]): boolean {
  return payments.some((payment) => payment.provider === "charipay" && payment.status === "failed");
}

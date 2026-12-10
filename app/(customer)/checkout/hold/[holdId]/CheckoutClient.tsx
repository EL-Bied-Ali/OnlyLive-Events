"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CustomerNavigation } from "@/components/customer-navigation";

interface CheckoutClientProps {
  reservationId: string;
  expiresAt: string;
  quantity: number;
  unitPriceCents: number;
  currency: string;
  categoryName: string;
  eventTitle: string;
}

export function CheckoutClient({
  reservationId,
  expiresAt,
  quantity,
  unitPriceCents,
  currency,
  categoryName,
  eventTitle,
}: CheckoutClientProps) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  const expired = secondsLeft <= 0;
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const total = ((quantity * unitPriceCents) / 100).toFixed(2);

  async function handlePay() {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/checkout/${reservationId}/start`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message ?? "Impossible de démarrer le paiement");
        return;
      }
      router.push(data.redirectUrl);
    } catch {
      setError("Erreur réseau, réessayez");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: "48px 16px" }}>
      <CustomerNavigation />
      <h1 style={{ fontSize: 26, marginBottom: 16 }}>Finaliser la réservation</h1>
      <div style={{ border: "1px solid #333", borderRadius: 12, padding: 20, marginBottom: 24 }}>
        <p style={{ margin: "0 0 4px" }}>{eventTitle}</p>
        <p style={{ margin: "0 0 4px", opacity: 0.8 }}>
          {quantity} × {categoryName}
        </p>
        <p style={{ fontSize: 20, fontWeight: 600, margin: "12px 0 0" }}>
          {total} {currency}
        </p>
      </div>

      {!expired ? (
        <p style={{ marginBottom: 16 }}>
          Votre réservation expire dans{" "}
          <strong>
            {minutes}:{seconds.toString().padStart(2, "0")}
          </strong>
        </p>
      ) : (
        <div role="alert" style={{ marginBottom: 16, color: "#ff6b6b" }}>
          <p>Votre réservation a expiré.</p>
          <Link href="/">Retour au catalogue</Link>
        </div>
      )}

      {error && <p style={{ color: "#ff6b6b" }}>{error}</p>}

      <button onClick={handlePay} disabled={expired || submitting} style={{ padding: 14, width: "100%" }}>
        {submitting ? "..." : "Payer"}
      </button>
    </main>
  );
}

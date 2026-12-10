"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

interface ReserveFormProps {
  ticketCategoryId: string;
  salesPhaseId: string;
  available: number;
  maxPerOrder: number;
}

export function ReserveForm({ ticketCategoryId, salesPhaseId, available, maxPerOrder }: ReserveFormProps) {
  const router = useRouter();
  const { status } = useSession();
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const selectedQuantity = Math.min(quantity, available, maxPerOrder);

  if (available <= 0) {
    return <p role="status" style={{ opacity: 0.6 }}>Épuisé</p>;
  }

  if (isRefreshing) {
    return <p role="alert" aria-live="assertive" style={{ color: "#ff6b6b" }}>{error}</p>;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (status !== "authenticated") {
      router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/holds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticketCategoryId, salesPhaseId, quantity: selectedQuantity }),
      });
      const data = await response.json();
      if (!response.ok) {
        const messages: Record<string, string> = {
          CATEGORY_NOT_AVAILABLE: "Cette catégorie n’est plus disponible.",
          EVENT_NOT_ON_SALE: "Les ventes de cet événement ne sont plus ouvertes.",
          EVENT_SALES_CLOSED: "La période de vente de cet événement est terminée.",
          INVALID_QUANTITY: "La quantité demandée n’est pas valide.",
          PHASE_NOT_AVAILABLE: "Ce tarif n’est plus disponible.",
          PHASE_SOLD_OUT: "Cette phase tarifaire ne dispose plus d’assez de billets. Les disponibilités ont été actualisées.",
          PURCHASE_LIMIT_EXCEEDED: "Vous avez atteint la limite de billets autorisée pour cet événement.",
          SOLD_OUT: "Cette catégorie ne dispose plus d’assez de billets. Les disponibilités ont été actualisées.",
        };
        setError(messages[data.error] ?? "La réservation n’a pas pu être effectuée. Vérifiez les informations et réessayez.");
        if ([
          "CATEGORY_NOT_AVAILABLE",
          "EVENT_NOT_ON_SALE",
          "EVENT_SALES_CLOSED",
          "PHASE_NOT_AVAILABLE",
          "PHASE_SOLD_OUT",
          "SOLD_OUT",
        ].includes(data.error)) {
          startTransition(() => router.refresh());
        }
        return;
      }
      router.push(`/checkout/hold/${data.reservationId}`);
    } catch {
      setError("Erreur réseau, réessayez");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <p role="status" aria-live="polite" style={{ flexBasis: "100%", margin: 0, opacity: 0.8 }}>
        {available} {available === 1 ? "billet disponible" : "billets disponibles"} pour ce tarif
      </p>
      <label htmlFor={`ticket-quantity-${ticketCategoryId}`}>Quantité</label>
      <select
        id={`ticket-quantity-${ticketCategoryId}`}
        aria-label="Quantité de billets"
        value={selectedQuantity}
        onChange={(event) => setQuantity(Number(event.target.value))}
        disabled={submitting}
        style={{ padding: 8 }}
      >
        {Array.from({ length: Math.min(maxPerOrder, available) }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <button type="submit" disabled={submitting} style={{ padding: "8px 16px" }}>
        {submitting ? "..." : "Réserver"}
      </button>
      {error && <p role="alert" aria-live="assertive" style={{ flexBasis: "100%", margin: 0, color: "#ff6b6b", fontSize: 14, overflowWrap: "anywhere" }}>{error}</p>}
    </form>
  );
}

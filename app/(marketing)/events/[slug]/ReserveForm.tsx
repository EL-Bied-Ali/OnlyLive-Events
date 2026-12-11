"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

const AVAILABILITY_ERRORS = new Set([
  "CATEGORY_NOT_AVAILABLE",
  "EVENT_NOT_ON_SALE",
  "EVENT_SALES_CLOSED",
  "PHASE_NOT_AVAILABLE",
  "PHASE_SOLD_OUT",
  "SOLD_OUT",
]);

interface ReserveFormProps {
  eventSlug: string;
  ticketCategoryId: string;
  salesPhaseId: string;
  available: number;
  maxPerOrder: number;
  priceCents: number;
  currency: string;
  initialQuantity: number;
  resumeSelection: boolean;
  selectionNotice: string | null;
}

export function ReserveForm({
  eventSlug,
  ticketCategoryId,
  salesPhaseId,
  available,
  maxPerOrder,
  priceCents,
  currency,
  initialQuantity,
  resumeSelection,
  selectionNotice,
}: ReserveFormProps) {
  const router = useRouter();
  const { status } = useSession();
  const formRef = useRef<HTMLFormElement>(null);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const selectedQuantity = Math.min(quantity, available, maxPerOrder);
  const formattedTotal = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format((priceCents * selectedQuantity) / 100);

  useEffect(() => {
    if (!resumeSelection) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
  }, [resumeSelection]);

  if (available <= 0) {
    return <p role="status" className="live-ticket-unavailable">Épuisé</p>;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (status === "loading") {
      return;
    }
    if (status === "unauthenticated") {
      const callbackUrl = new URL(`/events/${encodeURIComponent(eventSlug)}`, window.location.origin);
      callbackUrl.searchParams.set("ticketCategoryId", ticketCategoryId);
      callbackUrl.searchParams.set("salesPhaseId", salesPhaseId);
      callbackUrl.searchParams.set("quantity", String(selectedQuantity));
      callbackUrl.hash = "tickets";
      const returnTo = `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`;
      router.push(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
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
        const errorCode = typeof data.error === "string" ? data.error : "";
        setError(messages[errorCode] ?? "La réservation n’a pas pu être effectuée. Vérifiez les informations et réessayez.");
        if (AVAILABILITY_ERRORS.has(errorCode)) {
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
    <form ref={formRef} onSubmit={handleSubmit} className="live-reserve-form">
      <p role="status" aria-live="polite" className="live-ticket-stock live-reserve-availability">
        {available} {available === 1 ? "billet disponible" : "billets disponibles"} pour ce tarif
      </p>
      {selectionNotice ? <p role="status" className="live-reserve-selection-notice">{selectionNotice}</p> : null}
      <label htmlFor={`quantity-${ticketCategoryId}`}>Quantité</label>
      <select
        id={`quantity-${ticketCategoryId}`}
        aria-label="Quantité de billets"
        value={selectedQuantity}
        onChange={(event) => setQuantity(Number(event.target.value))}
        disabled={submitting || isRefreshing}
      >
        {Array.from({ length: Math.min(maxPerOrder, available) }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <div className="live-reserve-submit">
        <p className="live-reserve-total" aria-live="polite">
          <span>Total pour {selectedQuantity} {selectedQuantity === 1 ? "billet" : "billets"} :</span>
          <strong>{formattedTotal}</strong>
        </p>
        <button type="submit" disabled={submitting || isRefreshing || status === "loading"}>
          {isRefreshing ? "Actualisation…" : submitting ? "Réservation…" : status === "loading" ? "Vérification…" : "Réserver"}<span aria-hidden="true">→</span>
        </button>
      </div>
      {error ? <span className="live-reserve-error" role="alert">{error}</span> : null}
    </form>
  );
}

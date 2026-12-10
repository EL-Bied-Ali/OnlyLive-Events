import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatMoroccoDate } from "@/lib/datetime";
import { CustomerNavigation } from "@/components/customer-navigation";
import { ReserveForm } from "./ReserveForm";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const now = new Date();

  const event = await prisma.event.findFirst({
    where: { slug, status: { not: "draft" } },
    include: {
      venue: true,
      ticketCategories: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: {
          inventory: true,
          salesPhases: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });

  if (!event) {
    notFound();
  }

  const categoryIds = event.ticketCategories.map((category) => category.id);
  const expiredReservations = categoryIds.length > 0
    ? await prisma.reservation.groupBy({
        by: ["ticketCategoryId"],
        where: {
          ticketCategoryId: { in: categoryIds },
          status: "active",
          expiresAt: { lt: now },
        },
        _sum: { quantity: true },
      })
    : [];
  const expiredReservedByCategory = new Map(
    expiredReservations.map((reservation) => [reservation.ticketCategoryId, reservation._sum.quantity ?? 0]),
  );

  const limitedPhaseIds = event.ticketCategories.flatMap((category) =>
    category.salesPhases
      .filter((phase) => phase.phaseQuantityLimit !== null)
      .map((phase) => phase.id),
  );
  const phaseReservations = limitedPhaseIds.length > 0
    ? await prisma.reservation.groupBy({
        by: ["salesPhaseId"],
        where: {
          salesPhaseId: { in: limitedPhaseIds },
          OR: [
            { status: "converted" },
            { status: "active", expiresAt: { gte: now } },
          ],
        },
        _sum: { quantity: true },
      })
    : [];
  const reservedByPhase = new Map(
    phaseReservations.map((reservation) => [reservation.salesPhaseId, reservation._sum.quantity ?? 0]),
  );
  const availableForPhase = (
    categoryAvailable: number,
    phase: { id: string; phaseQuantityLimit: number | null },
  ) => {
    const phaseAvailable = phase.phaseQuantityLimit === null
      ? categoryAvailable
      : phase.phaseQuantityLimit - (reservedByPhase.get(phase.id) ?? 0);

    return Math.max(0, Math.min(categoryAvailable, phaseAvailable));
  };

  const salesAreOpen =
    event.status === "on_sale" &&
    event.salesOpenAt <= now &&
    event.salesCloseAt > now;

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 16px" }}>
      <CustomerNavigation />
      <h1 style={{ fontSize: 32, fontWeight: 700, marginBottom: 4 }}>{event.title}</h1>
      <p style={{ opacity: 0.8, marginBottom: 4 }}>
        {event.venue.name}, {event.venue.city}
      </p>
      <p style={{ opacity: 0.8, marginBottom: 24 }}>
        {formatMoroccoDate(event.startsAt, { dateStyle: "full", timeStyle: "short" })}
      </p>
      <p style={{ marginBottom: 32 }}>{event.description}</p>

      {event.status === "cancelled" ? (
        <p role="alert" style={{ padding: 16, borderRadius: 10, background: "#3d1d27", color: "#ffb0c0" }}>
          Cet événement est annulé. Les détenteurs de billets seront contactés par OnlyLive.
        </p>
      ) : null}

      {event.status === "sold_out" ? (
        <p role="alert" style={{ padding: 16, borderRadius: 10, background: "#3d1d27", color: "#ffb0c0" }}>
          Cet événement est complet. <Link href="/" style={{ color: "inherit", textDecoration: "underline" }}>Retour au catalogue</Link>
        </p>
      ) : null}

      <h2 style={{ fontSize: 22, marginBottom: 16 }}>Billets</h2>
      <div style={{ display: "grid", gap: 24 }}>
        {event.ticketCategories.map((category) => {
          const inventory = category.inventory;
          const available = inventory
            ? inventory.totalQuantity - inventory.reservedQuantity - inventory.soldQuantity + (expiredReservedByCategory.get(category.id) ?? 0)
            : 0;
          const phasesOpenNow = salesAreOpen
            ? category.salesPhases.filter(
                (phase) => phase.startsAt <= now && (!phase.endsAt || phase.endsAt > now),
              )
            : [];
          const openPhase = phasesOpenNow.find((phase) => availableForPhase(available, phase) > 0);
          const phaseIsSoldOut = available > 0 && phasesOpenNow.length > 0 && !openPhase;

          return (
            <div key={category.id} style={{ border: "1px solid #333", borderRadius: 12, padding: 20 }}>
              <h3 style={{ fontSize: 18, marginBottom: 4 }}>{category.name}</h3>
              {category.description && <p style={{ opacity: 0.7, marginBottom: 12 }}>{category.description}</p>}

              {available <= 0 ? <p role="status" style={{ opacity: 0.6 }}>Épuisé</p> : null}
              {phaseIsSoldOut ? <p role="status" style={{ opacity: 0.8 }}>Ce tarif est épuisé.</p> : null}
              {!openPhase && !phaseIsSoldOut && available > 0 && event.status !== "cancelled" && event.status !== "sold_out" ? <p style={{ opacity: 0.6 }}>Aucune vente ouverte pour le moment</p> : null}

              {openPhase && (
                <>
                  <p style={{ fontSize: 20, fontWeight: 600, marginBottom: 12 }}>
                    {(openPhase.priceCents / 100).toFixed(2)} {openPhase.currency}
                    <span style={{ fontSize: 14, opacity: 0.6, marginLeft: 8 }}>({openPhase.name})</span>
                  </p>
                  <ReserveForm
                    key={openPhase.id}
                    ticketCategoryId={category.id}
                    salesPhaseId={openPhase.id}
                    available={availableForPhase(available, openPhase)}
                    maxPerOrder={10}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}

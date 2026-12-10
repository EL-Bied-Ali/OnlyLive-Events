import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ReserveForm } from "./ReserveForm";
import { formatCurrency } from "@/lib/formatCurrency";
import {
  formatEventDay,
  formatEventMonth,
  formatEventMonthNumber,
  formatEventTime,
  formatEventYear,
} from "@/lib/formatEventDate";
import { CustomerNav } from "@/components/CustomerNav";
import {
  clampRequestedTicketQuantity,
  parseRequestedTicketSelection,
} from "@/lib/tickets/selection";

export const dynamic = "force-dynamic";

type EventSearchParams = {
  ticketCategoryId?: string | string[];
  salesPhaseId?: string | string[];
  quantity?: string | string[];
};

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<EventSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const requestedSelection = parseRequestedTicketSelection(query);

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

  const now = new Date();
  const salesAreOpen =
    event.status === "on_sale" && event.salesOpenAt <= now && event.salesCloseAt > now;
  const categoryIds = event.ticketCategories.map((category) => category.id);
  const expiredReservations = categoryIds.length > 0
    ? await prisma.reservation.groupBy({
        by: ["ticketCategoryId"],
        where: {
          ticketCategoryId: { in: categoryIds },
          status: "active",
          expiresAt: { lt: now },
          orderId: null,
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
            {
              status: "active",
              OR: [
                { expiresAt: { gte: now } },
                { orderId: { not: null } },
              ],
            },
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
  const availableForCategory = (category: (typeof event.ticketCategories)[number]) => {
    const inventory = category.inventory;
    return inventory
      ? Math.max(
          0,
          inventory.totalQuantity - inventory.reservedQuantity - inventory.soldQuantity +
            (expiredReservedByCategory.get(category.id) ?? 0),
        )
      : 0;
  };
  const requestedCategory = requestedSelection
    ? event.ticketCategories.find((category) => category.id === requestedSelection.ticketCategoryId) ?? null
    : null;
  const requestedPhase = requestedCategory?.salesPhases.find(
    (phase) => phase.id === requestedSelection?.salesPhaseId,
  ) ?? null;
  const restoredPhase =
    salesAreOpen &&
    requestedCategory &&
    requestedPhase &&
    requestedPhase.startsAt <= now &&
    (!requestedPhase.endsAt || requestedPhase.endsAt > now) &&
    availableForPhase(availableForCategory(requestedCategory), requestedPhase) > 0
      ? requestedPhase
      : null;
  const restoredAvailable =
    restoredPhase && requestedCategory
      ? availableForPhase(availableForCategory(requestedCategory), restoredPhase)
      : 0;
  const restoredQuantity =
    restoredPhase && requestedSelection
      ? clampRequestedTicketQuantity(requestedSelection.quantity, restoredAvailable, event.maxTicketsPerUser)
      : 1;
  const selectionUnavailable = requestedSelection !== null && restoredPhase === null;
  const selectionQuantityAdjusted =
    restoredPhase !== null && requestedSelection !== null && restoredQuantity !== requestedSelection.quantity;
  const eventDay = formatEventDay(event.startsAt);
  const eventMonth = formatEventMonth(event.startsAt, "long");
  const eventMonthNumber = formatEventMonthNumber(event.startsAt);
  const eventYear = formatEventYear(event.startsAt);
  const eventTime = formatEventTime(event.startsAt);
  const openPrices = salesAreOpen
    ? event.ticketCategories.flatMap((category) =>
        category.salesPhases
          .filter((phase) => phase.startsAt <= now && (!phase.endsAt || phase.endsAt > now))
          .map((phase) => ({ priceCents: phase.priceCents, currency: phase.currency })),
      )
    : [];
  const cheapestOpenPrice =
    openPrices.length > 0
      ? openPrices.reduce((best, current) =>
          current.priceCents < best.priceCents ? current : best,
        )
      : null;
  const fromPrice = cheapestOpenPrice
    ? formatCurrency(cheapestOpenPrice.priceCents, cheapestOpenPrice.currency)
    : null;
  const isTiakolaCasablanca = event.slug === "tiakola-casablanca-2026";
  const eventPosterUrl =
    event.coverImageUrl ??
    (isTiakolaCasablanca ? "/events/tiakola-casablanca-2026/poster.webp" : null);
  const eventBackdropUrl =
    isTiakolaCasablanca ? "/events/tiakola-casablanca-2026/hero.webp" : event.coverImageUrl;

  return (
    <main className="live-event-page">
      {eventBackdropUrl ? (
        <div className="live-event-backdrop" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- event artwork can be hosted on arbitrary approved origins. */}
          <img src={eventBackdropUrl} alt="" />
        </div>
      ) : null}
      <CustomerNav trailing={<Link href="/" className="live-back-link">← Tous les événements</Link>} />

      <section className="live-event-hero" aria-labelledby="event-title">
        <div className={`live-event-visual${eventPosterUrl ? " has-cover" : ""}`} aria-hidden="true">
          {eventPosterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- event artwork can be hosted on arbitrary approved origins.
            <img className="live-event-cover" src={eventPosterUrl} alt="" />
          ) : null}
          <span className="live-stage-number">{eventDay}·{eventMonthNumber}</span>
          <span className="live-stage-ring" />
          <span className="live-stage-scanline" />
          <span className="live-stage-caption">{event.venue.city}<br />{eventYear}</span>
          <span className={`live-stage-status ${salesAreOpen ? "is-live" : ""}`}>
            {salesAreOpen
              ? "Billets en vente"
              : event.status === "sold_out"
                ? "Complet"
                : event.status === "cancelled"
                  ? "Annulé"
                  : "Hors vente"}
          </span>
        </div>
        <div className="live-event-hero-copy">
          <p className="live-kicker"><span aria-hidden="true" /> OnlyLive présente</p>
          <h1 id="event-title">{event.title}</h1>
          <p className="live-event-description">{event.description}</p>
          <div className="live-event-purchase-row">
          <dl className="live-event-facts">
            <div><dt>Date</dt><dd><strong>{eventDay} {eventMonth}</strong><span>{eventYear} · {eventTime}</span></dd></div>
            <div><dt>Lieu</dt><dd><strong>{event.venue.name}</strong><span>{event.venue.city}, Maroc</span></dd></div>
          </dl>
          <div className="live-hero-actions">
            {salesAreOpen && fromPrice ? (
              <a className="live-hero-ticket-cta" href="#tickets">
                <span>Choisir mes billets</span>
                <span aria-hidden="true">↘</span>
              </a>
            ) : (
              <div className="live-hero-ticket-cta is-disabled" aria-disabled="true">
                <span>
                  {event.status === "sold_out"
                    ? "Billetterie complète"
                    : event.status === "cancelled"
                      ? "Événement annulé"
                      : "Vente indisponible"}
                </span>
                <span aria-hidden="true">—</span>
              </div>
            )}
            <p className="live-hero-price">
              {fromPrice ? (
                <>
                  <small>À partir de</small>
                  <strong>{fromPrice}</strong>
                </>
              ) : (
                <>
                  <small>Disponibilité</small>
                  <strong>
                    {event.status === "sold_out"
                      ? "Complet"
                      : event.status === "cancelled"
                        ? "Annulé"
                        : "Hors vente"}
                  </strong>
                </>
              )}
            </p>
          </div>
          </div>
        </div>
      </section>

      {event.status === "cancelled" ? (
        <p role="alert" className="live-event-alert">
          Cet événement est annulé. Les détenteurs de billets seront contactés par OnlyLive.
        </p>
      ) : null}
      {event.status === "sold_out" ? (
        <p role="alert" className="live-event-alert">
          Cet événement est complet. <Link href="/" className="live-event-alert-link">Retour au catalogue</Link>
        </p>
      ) : null}

      <section id="tickets" className="live-tickets" aria-labelledby="tickets-title">
        {selectionUnavailable ? (
          <p role="status" className="live-ticket-selection-notice">
            Le tarif choisi n’est plus disponible. Sélectionnez un tarif encore ouvert.
          </p>
        ) : null}
        <div className="live-section-heading">
          <p>Choisissez votre expérience</p>
          <h2 id="tickets-title">Billets</h2>
        </div>
        <div className="live-ticket-list">
          {event.ticketCategories.map((category) => {
            const available = availableForCategory(category);
            const phasesOpenNow = salesAreOpen
              ? category.salesPhases.filter(
                  (phase) => phase.startsAt <= now && (!phase.endsAt || phase.endsAt > now),
                )
              : [];
            const openPhase = phasesOpenNow.find(
              (phase) => availableForPhase(available, phase) > 0,
            );
            const isResumingSelection =
              restoredPhase !== null && requestedCategory?.id === category.id && restoredPhase.id === requestedSelection?.salesPhaseId;
            const selectedPhase = isResumingSelection ? restoredPhase : openPhase;
            const phaseIsSoldOut = available > 0 && phasesOpenNow.length > 0 && !openPhase;

            return (
              <article key={category.id} className="live-ticket-card">
                <div className="live-ticket-main">
                  <span className="live-ticket-notch" aria-hidden="true" />
                  <span className="live-ticket-label">Accès</span>
                  <h3>{category.name}</h3>
                  {category.description ? <p>{category.description}</p> : <p>Accès officiel · Billet numérique sécurisé</p>}
                  <span className="live-ticket-stock">
                    {available > 0 ? `${available} ${available === 1 ? "place disponible" : "places disponibles"}` : "Épuisé"}
                  </span>
                </div>

                <div className="live-ticket-action">
                  {!openPhase && !phaseIsSoldOut && available > 0 && event.status !== "cancelled" && event.status !== "sold_out" ? (
                    <p className="live-ticket-unavailable">Aucune vente ouverte pour le moment</p>
                  ) : null}
                  {phaseIsSoldOut ? (
                    <p role="status" className="live-ticket-unavailable">Ce tarif est épuisé.</p>
                  ) : null}

                  {selectedPhase ? (
                    <>
                      <p className="live-ticket-price">
                        <small>{selectedPhase.name}</small>
                        <strong>{formatCurrency(selectedPhase.priceCents, selectedPhase.currency)}</strong>
                      </p>
                      <ReserveForm
                        key={selectedPhase.id}
                        eventSlug={event.slug}
                        ticketCategoryId={category.id}
                        salesPhaseId={selectedPhase.id}
                        available={availableForPhase(available, selectedPhase)}
                        maxPerOrder={event.maxTicketsPerUser}
                        priceCents={selectedPhase.priceCents}
                        currency={selectedPhase.currency}
                        initialQuantity={isResumingSelection ? restoredQuantity : 1}
                        resumeSelection={isResumingSelection}
                        selectionNotice={
                          isResumingSelection && selectionQuantityAdjusted
                            ? `La quantité a été ajustée à ${restoredQuantity} billet${restoredQuantity > 1 ? "s" : ""} selon les disponibilités actuelles et la limite par commande.`
                            : null
                        }
                      />
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
        <p className="live-ticket-trust">Paiement hébergé et sécurisé · Billets émis uniquement après confirmation du prestataire</p>
      </section>
    </main>
  );
}

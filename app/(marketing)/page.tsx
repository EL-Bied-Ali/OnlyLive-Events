import Link from "next/link";
import { prisma } from "@/lib/db";
import { legalDocumentsApproved } from "@/lib/legal/approval";
import { formatEventDateOnly, formatEventDay, formatEventMonth } from "@/lib/formatEventDate";
import { publicEventCatalogWhere } from "@/lib/public-events";
import { CustomerNav } from "@/components/CustomerNav";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const events = await prisma.event.findMany({
    where: publicEventCatalogWhere(new Date()),
    include: { venue: true },
    orderBy: { startsAt: "asc" },
  });

  return (
    <main className="live-home">
      <CustomerNav trailing={<span className="live-nav-note">Casablanca · Maroc</span>} />

      <section className="live-home-hero" aria-labelledby="home-title">
        <p className="live-kicker"><span aria-hidden="true" /> Billetterie officielle</p>
        <h1 id="home-title">Le live commence<br /><em>ici.</em></h1>
        <div className="live-home-intro">
          <p>Des scènes qui vibrent. Des billets officiels. Une expérience pensée pour le public marocain.</p>
          <div className="live-home-meta">
            <span>{events.length.toString().padStart(2, "0")} date{events.length === 1 ? "" : "s"} à l’affiche</span>
            <a href="#program"><span>Voir la programmation</span><span aria-hidden="true">↓</span></a>
          </div>
        </div>
      </section>

      <section id="program" className="live-program" aria-labelledby="program-title">
        <div className="live-section-heading">
          <p>À l’affiche</p>
          <h2 id="program-title">Prochainement sur scène</h2>
        </div>

        {events.length === 0 ? <p className="live-empty">Aucun événement pour le moment.</p> : null}

        <ul className="live-event-list">
          {events.map((event, index) => {
            const day = formatEventDay(event.startsAt);
            const month = formatEventMonth(event.startsAt).replace(".", "");
            const eventThumbUrl =
              event.coverImageUrl ??
              (event.slug === "tiakola-casablanca-2026"
                ? "/events/tiakola-casablanca-2026/square.webp"
                : null);
            return (
              <li key={event.id}>
                <Link href={`/events/${event.slug}`} className="live-event-card">
                  <span className="live-event-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className={`live-event-thumb${eventThumbUrl ? "" : " is-empty"}`} aria-hidden="true">
                    {eventThumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- event artwork can be hosted on arbitrary approved origins.
                      <img src={eventThumbUrl} alt="" />
                    ) : null}
                  </span>
                  <span className="live-event-date" aria-label={formatEventDateOnly(event.startsAt)}>
                    <strong>{day}</strong><span>{month}</span>
                  </span>
                  <span className="live-event-copy">
                    <small>{event.venue.city} · {event.venue.name}</small>
                    <strong>{event.title}</strong>
                    <span>{event.status === "sold_out" ? "Complet" : "Découvrir les billets"}</span>
                  </span>
                  <span className="live-event-arrow" aria-hidden="true">↗</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {legalDocumentsApproved() && (
        <footer className="live-footer">
          <strong>OnlyLive</strong>
          <ul>
            <li><Link href="/legal/mentions-legales">Mentions légales</Link></li>
            <li><Link href="/legal/conditions-generales">CGV</Link></li>
            <li><Link href="/legal/politique-de-confidentialite">Confidentialité</Link></li>
            <li><Link href="/legal/politique-de-remboursement">Remboursement</Link></li>
          </ul>
        </footer>
      )}
    </main>
  );
}

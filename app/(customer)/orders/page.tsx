import Link from "next/link";
import { requireCustomerForPage } from "@/lib/auth/customer";
import { prisma } from "@/lib/db";
import { formatMoroccoDate } from "@/lib/datetime";
import { CustomerNavigation } from "@/components/customer-navigation";

export const dynamic = "force-dynamic";

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "En attente de paiement",
  paid: "Payée",
  failed: "Paiement échoué",
  cancelled: "Annulée",
  refunded: "Remboursée",
  partially_refunded: "Partiellement remboursée",
  paid_but_unfulfillable: "Payée — en cours de traitement par notre équipe",
};

const TICKET_STATUS_LABELS: Record<string, string> = {
  valid: "Valide",
  used: "Utilisé",
  cancelled: "Annulé",
};

export default async function CustomerOrdersPage() {
  const customer = await requireCustomerForPage("/orders");
  const orders = await prisma.order.findMany({
    where: {
      userId: customer.id,
      items: { some: { tickets: { some: {} } } },
    },
    include: {
      event: true,
      items: {
        include: {
          ticketCategory: true,
          tickets: { orderBy: { createdAt: "asc" } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 16px" }}>
      <CustomerNavigation />
      <header style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>Mes billets</h1>
        <p style={{ opacity: 0.8, margin: "0 0 16px" }}>
          Retrouvez vos billets récents et anciens, ainsi que leur statut.
        </p>
      </header>

      {orders.length === 0 ? (
        <p>Vous n&apos;avez pas encore de billets.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 16 }}>
          {orders.map((order) => (
            <li key={order.id}>
              <article style={{ border: "1px solid #333", borderRadius: 12, padding: 20 }}>
                <h2 style={{ fontSize: 21, margin: "0 0 8px" }}>{order.event.title}</h2>
                <p style={{ opacity: 0.8, margin: "0 0 8px" }}>
                  Commande {order.orderNumber} · {formatMoroccoDate(order.createdAt, { dateStyle: "medium" })}
                </p>
                <p style={{ margin: "0 0 16px" }}>
                  Statut de la commande{" "}
                  <strong>{ORDER_STATUS_LABELS[order.status] ?? order.status}</strong>
                </p>

                <ul style={{ display: "grid", gap: 12, margin: 0, paddingLeft: 20 }}>
                  {order.items.flatMap((item) =>
                    item.tickets.map((ticket) => (
                      <li key={ticket.id}>
                        <span>
                          {item.ticketCategory.name} — {TICKET_STATUS_LABELS[ticket.status] ?? ticket.status}
                        </span>
                        {" · "}
                        <Link href={`/orders/${order.id}/tickets/${ticket.id}`}>Voir le QR code</Link>
                      </li>
                    )),
                  )}
                </ul>
              </article>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

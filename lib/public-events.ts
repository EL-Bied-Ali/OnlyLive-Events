import type { Prisma } from "@prisma/client";
import { startOfMoroccoDay } from "@/lib/datetime";

/**
 * Published events remain visible when their start is in the future or while
 * Casablanca is still on the local calendar day on which they started.
 * Comparing against today's local midnight keeps same-day events visible
 * through the end of the day without adding an event end-time column.
 */
export function publicEventCatalogWhere(now: Date): Prisma.EventWhereInput {
  return {
    status: { in: ["published", "on_sale", "sold_out"] },
    startsAt: { gte: startOfMoroccoDay(now) },
  };
}

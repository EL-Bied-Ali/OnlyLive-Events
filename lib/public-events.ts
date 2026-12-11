import type { Prisma } from "@prisma/client";
import { startOfMoroccoDay } from "@/lib/formatEventDate";

export function publicEventCatalogWhere(now: Date): Prisma.EventWhereInput {
  return {
    status: { in: ["published", "on_sale", "sold_out"] },
    startsAt: { gte: startOfMoroccoDay(now) },
  };
}

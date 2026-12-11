import { describe, expect, it } from "vitest";
import { publicEventCatalogWhere } from "@/lib/public-events";

describe("public event catalogue time window", () => {
  // Historical instants throughout: Morocco's DST-like schedule is
  // government-announced and a future literal's assumed offset (e.g.
  // "+01:00" for a date that was still months away) can stop matching
  // reality once that date actually arrives and the real decree differs --
  // see tests/unit/formatEventDate.test.ts for the same reasoning.
  it("keeps an already-started event visible through its Casablanca calendar day", () => {
    const now = new Date("2025-11-10T15:00:00+01:00");
    const where = publicEventCatalogWhere(now);

    expect(where).toEqual({
      status: { in: ["published", "on_sale", "sold_out"] },
      startsAt: { gte: new Date("2025-11-09T23:00:00.000Z") },
    });

    const alreadyStartedToday = new Date("2025-11-10T10:00:00+01:00");
    const yesterday = new Date("2025-11-09T22:59:59.999Z");
    const startOfDay = (where.startsAt as { gte: Date }).gte;

    expect(alreadyStartedToday.getTime()).toBeGreaterThanOrEqual(startOfDay.getTime());
    expect(yesterday.getTime()).toBeLessThan(startOfDay.getTime());
  });

  it("switches the catalogue boundary at Casablanca midnight", () => {
    const justAfterMidnight = new Date("2025-11-10T00:15:00+01:00");

    expect(publicEventCatalogWhere(justAfterMidnight).startsAt).toEqual({
      gte: new Date("2025-11-09T23:00:00.000Z"),
    });
  });
});

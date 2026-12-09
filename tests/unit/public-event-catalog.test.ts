import { describe, expect, it } from "vitest";
import { publicEventCatalogWhere } from "@/lib/public-events";

describe("public event catalogue time window", () => {
  it("keeps events visible through their Casablanca calendar day and hides earlier dates", () => {
    const now = new Date("2026-12-09T12:00:00.000Z");
    const where = publicEventCatalogWhere(now);
    const events = [
      { status: "on_sale", startsAt: new Date("2026-12-08T22:59:59.999Z"), slug: "previous-day" },
      { status: "published", startsAt: new Date("2026-12-08T23:00:00.000Z"), slug: "today-started" },
      { status: "sold_out", startsAt: new Date("2026-12-09T11:00:00.000Z"), slug: "today-ongoing" },
      { status: "published", startsAt: new Date("2026-12-09T12:01:00.000Z"), slug: "future" },
      { status: "draft", startsAt: new Date("2026-12-10T12:00:00.000Z"), slug: "draft" },
    ];

    expect(where).toEqual({
      status: { in: ["published", "on_sale", "sold_out"] },
      startsAt: { gte: new Date("2026-12-08T23:00:00.000Z") },
    });

    const visibleStatuses = new Set<string>(["published", "on_sale", "sold_out"]);
    const visible = events.filter(
      (event) => visibleStatuses.has(event.status) && event.startsAt >= new Date("2026-12-08T23:00:00.000Z"),
    );

    expect(visible.map(({ slug }) => slug)).toEqual(["today-started", "today-ongoing", "future"]);
  });

  it("hides the previous day's events as soon as Casablanca reaches midnight", () => {
    const now = new Date("2026-12-09T23:00:00.000Z");
    const where = publicEventCatalogWhere(now);

    expect(where).toEqual({
      status: { in: ["published", "on_sale", "sold_out"] },
      startsAt: { gte: new Date("2026-12-09T23:00:00.000Z") },
    });
  });

  it("uses Casablanca midnight while UTC is still on the previous date", () => {
    const now = new Date("2026-12-10T00:15:00+01:00");
    const where = publicEventCatalogWhere(now);
    const events = [
      { slug: "yesterday", startsAt: new Date("2026-12-09T23:59:00+01:00") },
      { slug: "today", startsAt: new Date("2026-12-10T00:05:00+01:00") },
      { slug: "tomorrow", startsAt: new Date("2026-12-11T00:05:00+01:00") },
    ];

    expect(where).toEqual({
      status: { in: ["published", "on_sale", "sold_out"] },
      startsAt: { gte: new Date("2026-12-09T23:00:00.000Z") },
    });

    const casablancaVisible = events.filter(
      ({ startsAt }) => startsAt >= new Date("2026-12-09T23:00:00.000Z"),
    );
    const utcMidnightVisible = events.filter(
      ({ startsAt }) => startsAt >= new Date("2026-12-09T00:00:00.000Z"),
    );

    expect(casablancaVisible.map(({ slug }) => slug)).toEqual(["today", "tomorrow"]);
    expect(utcMidnightVisible.map(({ slug }) => slug)).toEqual(["yesterday", "today", "tomorrow"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  formatMoroccoDate,
  formatEventDay,
  formatEventMonthNumber,
  formatEventTime,
  formatEventYear,
  startOfMoroccoDay,
} from "@/lib/formatEventDate";

describe("Morocco event date formatting", () => {
  it("renders Morocco local time independently of the server timezone", () => {
    // Use a historical instant whose Casablanca offset is settled in tzdata,
    // rather than a future date whose rules can change between ICU releases.
    const startsAt = new Date("2025-07-05T19:00:00.000Z");

    expect(formatEventDay(startsAt)).toBe("05");
    expect(formatEventMonthNumber(startsAt)).toBe("07");
    expect(formatEventYear(startsAt)).toBe("2025");
    expect(formatEventTime(startsAt)).toBe("20:00");
  });

  it("formats administrative timestamps in Casablanca time", () => {
    const timestamp = new Date("2025-07-05T19:00:00.000Z");

    expect(formatMoroccoDate(timestamp, { dateStyle: "medium", timeStyle: "short" })).toContain("20:00");
  });

  it("calculates the start of the Casablanca calendar day", () => {
    const justAfterMidnight = new Date("2026-12-10T00:15:00+01:00");

    expect(startOfMoroccoDay(justAfterMidnight).toISOString()).toBe("2026-12-09T23:00:00.000Z");
  });
});

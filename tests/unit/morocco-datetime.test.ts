import { describe, expect, it } from "vitest";
import { formatMoroccoDate, formatMoroccoDateKey, formatMoroccoDateTime, startOfMoroccoDay } from "@/lib/datetime";

describe("public date formatting in Africa/Casablanca", () => {
  it("keeps the Morocco calendar date when UTC crosses local midnight", () => {
    expect(
      formatMoroccoDate(new Date("2024-12-04T23:30:00.000Z"), {
        dateStyle: "full",
        timeStyle: "short",
      }),
    ).toBe("jeudi 5 décembre 2024 à 00:30");
  });

  it("uses the Morocco winter and Ramadan offsets", () => {
    const options: Intl.DateTimeFormatOptions = { dateStyle: "full", timeStyle: "short" };

    expect(formatMoroccoDate(new Date("2024-03-20T00:00:00.000Z"), options)).toBe(
      "mercredi 20 mars 2024 à 00:00",
    );
    expect(formatMoroccoDate(new Date("2024-12-05T19:00:00.000Z"), options)).toBe(
      "jeudi 5 décembre 2024 à 20:00",
    );
  });

  it("follows both Morocco daylight-saving transitions", () => {
    const options: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    };

    expect(formatMoroccoDate(new Date("2024-03-10T01:59:00.000Z"), options)).toBe("10/03/2024 02:59");
    expect(formatMoroccoDate(new Date("2024-03-10T02:00:00.000Z"), options)).toBe("10/03/2024 02:00");
    expect(formatMoroccoDate(new Date("2024-04-14T01:59:00.000Z"), options)).toBe("14/04/2024 01:59");
    expect(formatMoroccoDate(new Date("2024-04-14T02:00:00.000Z"), options)).toBe("14/04/2024 03:00");

    expect(startOfMoroccoDay(new Date("2024-03-10T02:00:00.000Z"))).toEqual(new Date("2024-03-09T23:00:00.000Z"));
    expect(startOfMoroccoDay(new Date("2024-04-14T02:00:00.000Z"))).toEqual(new Date("2024-04-14T00:00:00.000Z"));
  });

  it.each(["UTC", "America/New_York"])("does not depend on the server process timezone (%s)", (timezone) => {
    const originalTimezone = process.env.TZ;
    process.env.TZ = timezone;

    try {
      expect(
        formatMoroccoDate(new Date("2024-12-05T19:00:00.000Z"), {
          dateStyle: "full",
          timeStyle: "short",
        }),
      ).toBe("jeudi 5 décembre 2024 à 20:00");
      expect(formatMoroccoDateTime(new Date("2024-12-05T19:00:00.000Z"))).toBe("2024-12-05T20:00");
      expect(formatMoroccoDateKey(new Date("2024-12-05T19:00:00.000Z"))).toBe("2024-12-05");
    } finally {
      if (originalTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimezone;
    }
  });
});

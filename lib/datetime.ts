export const MOROCCO_TIME_ZONE = "Africa/Casablanca";

const moroccoCalendarFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MOROCCO_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function moroccoDateParts(date: Date) {
  const parts = Object.fromEntries(
    moroccoCalendarFormatter
      .formatToParts(date)
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );

  return {
    year: parts.year as number,
    month: parts.month as number,
    day: parts.day as number,
    hour: parts.hour as number,
    minute: parts.minute as number,
    second: parts.second as number,
  };
}

function moroccoWallClockToInstant(year: number, month: number, day: number, hour: number, minute: number) {
  const desiredEpoch = Date.UTC(year, month - 1, day, hour, minute);
  let instant = desiredEpoch;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const shown = moroccoDateParts(new Date(instant));
    const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
    instant += desiredEpoch - shownAsUtc;
  }

  return new Date(instant);
}

/** Returns local midnight at the start of the supplied date in Casablanca. */
export function startOfMoroccoDay(date: Date): Date {
  const { year, month, day } = moroccoDateParts(date);
  return moroccoWallClockToInstant(year, month, day, 0, 0);
}

/** Formats a date for display using Morocco's official IANA timezone. */
export function formatMoroccoDate(date: Date, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }): string {
  return new Intl.DateTimeFormat("fr-MA", {
    ...options,
    timeZone: MOROCCO_TIME_ZONE,
  }).format(date);
}

/** Returns the Casablanca calendar date in a filename-safe ISO-like format. */
export function formatMoroccoDateKey(date: Date): string {
  const { year, month, day } = moroccoDateParts(date);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Formats a Morocco wall-clock date for a datetime-local input. */
export function formatMoroccoDateTime(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: MOROCCO_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, value]),
  );

  return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
}

const EVENT_TIME_ZONE = "Africa/Casablanca";

const moroccoCalendarFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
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

export function startOfMoroccoDay(date: Date): Date {
  const { year, month, day } = moroccoDateParts(date);
  return moroccoWallClockToInstant(year, month, day, 0, 0);
}

export function formatMoroccoDate(
  date: Date,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  return new Intl.DateTimeFormat("fr-MA", {
    ...options,
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

/**
 * Event schedules are stored as instants but shown in the event's Morocco
 * local time. Keeping the timezone explicit prevents Vercel/UTC from
 * shifting customer-facing hours.
 */
export function formatEventDate(date: Date, style: "full" | "long" = "full"): string {
  return new Intl.DateTimeFormat("fr-MA", {
    dateStyle: style,
    timeStyle: "short",
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventDateOnly(date: Date, style: "full" | "long" = "long"): string {
  return new Intl.DateTimeFormat("fr-MA", {
    dateStyle: style,
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventDay(date: Date): string {
  return new Intl.DateTimeFormat("fr-MA", {
    day: "2-digit",
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventMonth(date: Date, style: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat("fr-MA", {
    month: style,
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventMonthNumber(date: Date): string {
  return new Intl.DateTimeFormat("fr-MA", {
    month: "2-digit",
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventYear(date: Date): string {
  return new Intl.DateTimeFormat("fr-MA", {
    year: "numeric",
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

export function formatEventTime(date: Date): string {
  return new Intl.DateTimeFormat("fr-MA", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: EVENT_TIME_ZONE,
  }).format(date);
}

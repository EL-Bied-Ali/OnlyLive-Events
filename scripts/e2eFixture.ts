const MINUTE_IN_MS = 60 * 1000;
const DAY_IN_MS = 24 * 60 * MINUTE_IN_MS;

export const E2E_EVENT = {
  slug: "e2e-shared-event",
  title: "E2E Shared Event",
  description: "Future event used by the automated end-to-end suite.",
} as const;

export function createE2eEventSchedule(now = new Date()) {
  const startsAt = new Date(now.getTime() + 30 * DAY_IN_MS);
  const salesOpenAt = new Date(now.getTime() - MINUTE_IN_MS);
  const salesCloseAt = new Date(startsAt.getTime() - MINUTE_IN_MS);

  return { startsAt, salesOpenAt, salesCloseAt };
}

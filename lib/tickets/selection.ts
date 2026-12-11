const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface RequestedTicketSelection {
  ticketCategoryId: string;
  salesPhaseId: string;
  quantity: number;
}

type TicketSelectionSearchParams = {
  ticketCategoryId?: string | string[];
  salesPhaseId?: string | string[];
  quantity?: string | string[];
};

export function parseRequestedTicketSelection(
  searchParams: TicketSelectionSearchParams,
): RequestedTicketSelection | null {
  const { ticketCategoryId, salesPhaseId, quantity: rawQuantity } = searchParams;
  if (
    typeof ticketCategoryId !== "string" ||
    typeof salesPhaseId !== "string" ||
    typeof rawQuantity !== "string" ||
    !UUID_PATTERN.test(ticketCategoryId) ||
    !UUID_PATTERN.test(salesPhaseId) ||
    !/^\d{1,4}$/.test(rawQuantity)
  ) {
    return null;
  }

  const quantity = Number(rawQuantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000) {
    return null;
  }

  return { ticketCategoryId, salesPhaseId, quantity };
}

export function clampRequestedTicketQuantity(
  quantity: number,
  available: number,
  maxPerOrder: number,
): number {
  return Math.max(1, Math.min(quantity, available, maxPerOrder));
}

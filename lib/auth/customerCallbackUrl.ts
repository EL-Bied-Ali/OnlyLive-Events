const INTERNAL_ORIGIN = "https://onlylive.invalid";
const SAFE_SEGMENT = "[A-Za-z0-9][A-Za-z0-9_-]*";
const EVENT_DESTINATION = new RegExp(`^/events/${SAFE_SEGMENT}/?$`);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CUSTOMER_DESTINATIONS = [
  /^\/$/,
  EVENT_DESTINATION,
  new RegExp(`^/checkout/hold/${SAFE_SEGMENT}/?$`),
  new RegExp(`^/pay/fake/${SAFE_SEGMENT}/?$`),
  /^\/mes-billets\/?$/,
  /^\/mes-commandes\/?$/,
  /^\/mon-compte\/?$/,
  new RegExp(`^/orders/${SAFE_SEGMENT}/?$`),
  new RegExp(`^/orders/${SAFE_SEGMENT}/tickets/${SAFE_SEGMENT}/?$`),
];

export function getSafeCustomerCallbackUrl(callbackUrl: string | null | undefined): string {
  if (
    !callbackUrl ||
    !callbackUrl.startsWith("/") ||
    callbackUrl.startsWith("//") ||
    callbackUrl.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(callbackUrl)
  ) {
    return "/";
  }

  let destination: URL;
  try {
    destination = new URL(callbackUrl, INTERNAL_ORIGIN);
  } catch {
    return "/";
  }

  if (destination.origin !== INTERNAL_ORIGIN) {
    return "/";
  }

  if (!CUSTOMER_DESTINATIONS.some((pattern) => pattern.test(destination.pathname))) {
    return "/";
  }

  if (!EVENT_DESTINATION.test(destination.pathname)) {
    return destination.pathname;
  }

  const categoryIds = destination.searchParams.getAll("ticketCategoryId");
  const phaseIds = destination.searchParams.getAll("salesPhaseId");
  const quantities = destination.searchParams.getAll("quantity");
  const categoryId = categoryIds[0] ?? "";
  const phaseId = phaseIds[0] ?? "";
  const rawQuantity = quantities[0] ?? "";
  const quantity = quantities.length === 1 ? Number(rawQuantity) : NaN;
  const safeHash = destination.hash === "#tickets" ? "#tickets" : "";

  if (
    categoryIds.length !== 1 ||
    phaseIds.length !== 1 ||
    quantities.length !== 1 ||
    !UUID_PATTERN.test(categoryId) ||
    !UUID_PATTERN.test(phaseId) ||
    !/^\d{1,4}$/.test(rawQuantity) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 1000
  ) {
    return `${destination.pathname}${safeHash}`;
  }

  const selection = new URLSearchParams({
    ticketCategoryId: categoryId,
    salesPhaseId: phaseId,
    quantity: String(quantity),
  });

  return `${destination.pathname}?${selection.toString()}${safeHash}`;
}

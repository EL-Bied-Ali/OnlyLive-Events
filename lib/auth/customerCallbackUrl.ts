const INTERNAL_ORIGIN = "https://onlylive.invalid";
const SAFE_SEGMENT = "[A-Za-z0-9][A-Za-z0-9_-]*";

const CUSTOMER_DESTINATIONS = [
  /^\/$/,
  new RegExp(`^/events/${SAFE_SEGMENT}/?$`),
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

  return CUSTOMER_DESTINATIONS.some((pattern) => pattern.test(destination.pathname))
    ? destination.pathname
    : "/";
}

import { describe, expect, it } from "vitest";

import HomePage from "@/app/(marketing)/page";
import { CustomerNavigation } from "@/components/customer-navigation";
import { createTestEvent } from "../helpers/fixtures";

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node && typeof node === "object" && "props" in node) {
    return collectText((node as { props: { children?: unknown } }).props.children);
  }
  return "";
}

function collectLinks(node: unknown): Array<{ href: string; text: string }> {
  if (Array.isArray(node)) return node.flatMap(collectLinks);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  if ("type" in node && node.type === CustomerNavigation) return collectLinks(CustomerNavigation());

  const props = (node as { props: { href?: unknown; children?: unknown } }).props;
  const current = typeof props.href === "string" ? [{ href: props.href, text: collectText(props.children) }] : [];
  return [...current, ...collectLinks(props.children)];
}

describe("marketing home navigation", () => {
  it("shows one shared navigation before the event cards in date order", async () => {
    const firstStartsAt = new Date(Date.now() + 2 * 86_400_000);
    const secondStartsAt = new Date(Date.now() + 3 * 86_400_000);
    const { event: firstEvent } = await createTestEvent({ title: "Navigation premier événement", startsAt: firstStartsAt });
    const { event: secondEvent } = await createTestEvent({ title: "Navigation deuxième événement", startsAt: secondStartsAt });

    const page = await HomePage();
    const links = collectLinks(page);
    const eventLinks = links.filter(({ href }) => href.startsWith("/events/"));
    const firstIndex = eventLinks.findIndex(({ href }) => href === `/events/${firstEvent.slug}`);
    const secondIndex = eventLinks.findIndex(({ href }) => href === `/events/${secondEvent.slug}`);

    expect(links.slice(0, 2)).toEqual([
      { href: "/", text: "Événements" },
      { href: "/orders", text: "Mes billets" },
    ]);
    expect(links.filter(({ href }) => href === "/")).toHaveLength(1);
    expect(links.filter(({ href }) => href === "/orders")).toHaveLength(1);
    expect(eventLinks.filter(({ href }) => href === `/events/${firstEvent.slug}`)).toHaveLength(1);
    expect(eventLinks.filter(({ href }) => href === `/events/${secondEvent.slug}`)).toHaveLength(1);
    expect(firstIndex).toBeGreaterThanOrEqual(0);
    expect(secondIndex).toBeGreaterThan(firstIndex);
  });
});

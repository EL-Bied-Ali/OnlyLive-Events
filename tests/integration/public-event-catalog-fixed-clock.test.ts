import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(marketing)/page";
import { createTestEvent } from "../helpers/fixtures";

function collectText(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node && typeof node === "object" && "props" in node) {
    return collectText((node as { props: { children?: unknown } }).props.children);
  }
  return "";
}

describe("public event catalogue on the homepage", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hides yesterday's event and keeps today's already-started event visible in Casablanca time", async () => {
    await createTestEvent({
      title: "Événement de la veille",
      startsAt: new Date("2026-12-09T22:00:00+01:00"),
    });
    await createTestEvent({
      title: "Événement du jour déjà commencé",
      startsAt: new Date("2026-12-10T10:00:00+01:00"),
    });
    await createTestEvent({
      title: "Événement de demain",
      startsAt: new Date("2026-12-11T10:00:00+01:00"),
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T15:00:00+01:00"));

    const page = await HomePage();
    const content = collectText(page);

    expect(content).not.toContain("Événement de la veille");
    expect(content).toContain("Événement du jour déjà commencé");
    expect(content).toContain("Événement de demain");
  });
});

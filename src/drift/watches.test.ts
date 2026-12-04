import { describe, expect, it } from "vitest";
import { watches } from "./watches.js";

describe("the drift watch registry", () => {
  it("registers 4 watches with unique slugs", () => {
    expect(watches).toHaveLength(4);
    const slugs = watches.map((watch) => watch.slug);
    expect(new Set(slugs).size).toBe(4);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("every watch has error floor > warn floor", () => {
    for (const watch of watches) {
      expect(watch.floors.error).toBeGreaterThan(watch.floors.warn);
      expect(watch.floors.warn).toBeGreaterThan(0);
      expect(watch.floors.error).toBeLessThanOrEqual(1);
    }
  });

  it("every watch names a heading, a doc and at least one path prefix", () => {
    for (const watch of watches) {
      expect(watch.heading).toMatch(/^#{1,6} /);
      expect(watch.doc.length).toBeGreaterThan(0);
      expect(watch.watches.length).toBeGreaterThan(0);
    }
  });
});

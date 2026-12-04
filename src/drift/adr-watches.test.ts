import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adrRelations, adrStatus } from "./adr.js";
import { adrWatches } from "./adr-watches.js";

// The watches judge another repo's decision records (docs-drift runs from that
// repo's checkout). When this package stands alone there are none on disk, so
// the live-record checks skip rather than fail.
const root = join(import.meta.dirname, "..", "..", "..", "..");
const decisions = join(root, "docs", "Decisions");
const decisionsPresent = existsSync(decisions);
const records = decisionsPresent
  ? readdirSync(decisions).filter((n) => /^\d{4}-.*\.md$/.test(n))
  : [];
const read = (name: string) => readFileSync(join(decisions, name), "utf8");
const numberOf = (path: string) => path.split("/").pop()!.slice(0, 4);

/** Every live record that says it amends `n`, or that `n` says amends it. */
function liveAmenders(n: string): string[] {
  const own = read(records.find((r) => r.startsWith(n))!);
  const back = adrRelations(own, "Amended by");
  const forward = records
    .filter((r) => adrRelations(read(r), "Amends").includes(n))
    .map((r) => r.slice(0, 4));
  return [...new Set([...back, ...forward])].filter((m) => {
    const file = records.find((r) => r.startsWith(m));
    return file !== undefined && adrStatus(read(file)) === "Accepted";
  });
}

describe("the ADR watch registry", () => {
  it("registers each record once, as an adr watch on its Decision", () => {
    expect(new Set(adrWatches.map((w) => w.slug)).size).toBe(adrWatches.length);
    for (const watch of adrWatches) {
      expect(watch.kind).toBe("adr");
      expect(watch.heading).toBe("## Decision");
      expect(watch.watches.length).toBeGreaterThan(0);
      expect(watch.floors.error).toBeGreaterThan(watch.floors.warn);
    }
  });

  describe.skipIf(!decisionsPresent)("against the live records", () => {
    it.each(adrWatches.map((w) => [w.slug, w] as const))("%s is a record still in force", (_, watch) => {
      expect(existsSync(join(root, watch.doc)), watch.doc).toBe(true);
      const markdown = readFileSync(join(root, watch.doc), "utf8");
      expect(adrStatus(markdown)).toBe("Accepted");
      expect(adrRelations(markdown, "Superseded by")).toEqual([]);
      expect(markdown).toMatch(/^## Decision$/m);
    });

    it.each(adrWatches.map((w) => [w.slug, w] as const))("%s reads every live record that amends it", (_, watch) => {
      const expected = liveAmenders(numberOf(watch.doc)).sort();
      const reads = (watch.alsoRead ?? []).map(numberOf).sort();
      expect(reads).toEqual(expected);
    });
  });
});

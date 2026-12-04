import { describe, expect, it } from "vitest";
import { adrExcerpt, adrRelations, adrStatus } from "./adr.js";

const record = [
  "# 0021 — Workspace tenancy",
  "",
  "- **Status:** Accepted (2026-09-02)",
  "- **Amended by:** [0054 — MCP](0054-mcp.md) and [0057 — writes](0057-writes.md)",
  "",
  "## Decision",
  "",
  "Every write checks the workspace.",
  "",
  "## Why",
  "",
  "A leak is the worst defect.",
  "",
  "## Amendment (2026-09-02): owners only",
  "",
  "Bank connections are owner-only.",
  "",
  "## Consequences",
  "",
  "More checks.",
].join("\n");

describe("adr", () => {
  it("reads the status word and the numbers a relation names", () => {
    expect(adrStatus(record)).toBe("Accepted");
    expect(adrStatus(record.replace("Accepted", "Superseded"))).toBe("Superseded");
    expect(adrRelations(record, "Amended by")).toEqual(["0054", "0057"]);
    expect(adrRelations(record, "Supersedes")).toEqual([]);
  });

  it("excerpts the title, the Decision and every Amendment — never Why or Consequences", () => {
    const excerpt = adrExcerpt(record)!;
    expect(excerpt).toContain("# 0021 — Workspace tenancy");
    expect(excerpt).toContain("Every write checks the workspace.");
    expect(excerpt).toContain("Bank connections are owner-only.");
    expect(excerpt).not.toContain("A leak is the worst defect.");
    expect(excerpt).not.toContain("More checks.");
  });

  it("appends an amending record's own Decision after the record's", () => {
    const amender = "# 0057 — Writes\n\n## Decision\n\nAnnotations may be written.\n\n## Why\n\nBecause.";
    const excerpt = adrExcerpt(record, [amender])!;
    expect(excerpt.indexOf("Every write checks")).toBeLessThan(excerpt.indexOf("Annotations may be written."));
    expect(excerpt).toContain("Amended by:");
    expect(excerpt).not.toContain("Because.");
  });

  it("gives nothing for a record with no Decision, so the caller skips it", () => {
    expect(adrExcerpt("# 0001 — Old\n\n## Context\n\nText.")).toBeUndefined();
  });
});

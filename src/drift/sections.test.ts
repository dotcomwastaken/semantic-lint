import { describe, expect, it } from "vitest";
import { extractSection } from "./sections.js";

const doc = [
  "# Finn",
  "",
  "## Monorepo",
  "monorepo body",
  "",
  "## Route Pattern",
  "route body line 1",
  "",
  "### Ordering",
  "subsection body",
  "",
  "## Error Handling",
  "error body",
  "",
  "# Tail",
  "tail body",
].join("\n");

describe("extractSection", () => {
  it("captures the section from its heading to the next same-level heading", () => {
    expect(extractSection(doc, "## Route Pattern")).toBe(
      ["## Route Pattern", "route body line 1", "", "### Ordering", "subsection body", ""].join(
        "\n",
      ),
    );
  });

  it("stops at a higher-level heading", () => {
    expect(extractSection(doc, "## Error Handling")).toBe(
      ["## Error Handling", "error body", ""].join("\n"),
    );
  });

  it("runs to the end of the doc when no next heading exists", () => {
    expect(extractSection("# Tail\n tail body", "# Tail")).toBe("# Tail\n tail body");
  });

  it("matches a top-level section and includes everything beneath it", () => {
    expect(extractSection(doc, "# Finn")).toContain("## Route Pattern");
    expect(extractSection(doc, "# Finn")).not.toContain("# Tail");
  });

  it("returns undefined on a miss", () => {
    expect(extractSection(doc, "## No Such Section")).toBeUndefined();
    expect(extractSection("", "## Route Pattern")).toBeUndefined();
  });

  it("tolerates leading/trailing whitespace around the heading line", () => {
    expect(extractSection("  ## Route Pattern  \nbody", "## Route Pattern")).toBe(
      "  ## Route Pattern  \nbody",
    );
  });
});

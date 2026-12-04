import { describe, expect, it } from "vitest";
import { renderStandfirst, standfirstUnits, touchedBy } from "./units.js";

const OVERVIEW = "apps/web/src/components/overview/overview-brief.ts";
const MOVE = "apps/web/src/lib/finn-move.ts";

function record(output: unknown, overrides: Partial<{ module: string; fn: string; test: string; touches: string[] }> = {}) {
  return { module: OVERVIEW, fn: "overviewBrief", test: "a test", touches: [], output, ...overrides };
}

const sentence = {
  headline: "August is done.",
  lede: "Less went out than the plan allowed for.",
  facts: [{ value: "$1,800.00", label: "spent" }, { value: "All 64 transactions" }],
  move: { label: "Nothing needs you today.", to: { to: "/x" } },
};

describe("renderStandfirst", () => {
  it("reads a sentence-led opening top to bottom, facts joined as the rule shows them", () => {
    expect(renderStandfirst(sentence)).toBe(
      [
        "head: August is done.",
        "lede: Less went out than the plan allowed for.",
        "facts: $1,800.00 spent · All 64 transactions",
        "move: Nothing needs you today.",
      ].join("\n"),
    );
  });

  it("reads a figure-led opening as its figure and hint, with no empty lines", () => {
    expect(
      renderStandfirst({
        figure: { label: "Spent", value: "$1,890.00", hint: "August" },
        lede: "Seven things repeat.",
        facts: [],
      }),
    ).toBe("figure: $1,890.00 (Spent)\nhint: August\nlede: Seven things repeat.");
  });
});

describe("standfirstUnits", () => {
  it("keeps only standfirst-shaped outputs and merges duplicates' sources", () => {
    const units = standfirstUnits([
      { testFile: "a.test.ts", records: [record(sentence, { touches: [MOVE] }), record("a plain string output")] },
      { testFile: "b.test.ts", records: [record(sentence, { test: "another test" })] },
    ]);

    expect(units).toHaveLength(1);
    expect(units[0]?.path).toMatch(/^apps\/web\/src\/components\/overview\/overview-brief\.ts#standfirst\/overviewBrief\/[0-9a-f]{8}$/);
    expect(units[0]?.test).toBe("a test");
    expect(units[0]?.sources.sort()).toEqual([MOVE, "a.test.ts", "b.test.ts", OVERVIEW].sort());
  });
});

describe("touchedBy", () => {
  it("re-grades an opening when a module it calls changes, and leaves the rest", () => {
    const units = standfirstUnits([
      { testFile: "a.test.ts", records: [record(sentence, { touches: [MOVE] })] },
      {
        testFile: "c.test.ts",
        records: [record({ ...sentence, headline: "July is done." }, { module: "apps/web/src/components/runway/runway-brief.ts" })],
      },
    ]);

    expect(touchedBy(units, new Set([MOVE])).map((u) => u.content.split("\n")[0])).toEqual([
      "head: August is done.",
    ]);
  });
});

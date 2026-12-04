import { describe, expect, it, vi } from "vitest";
import { createStubJudge, JudgeError } from "@dcwt/drift";
import type { Judge, JudgeRequest, JudgeUsage, JudgeVerdict } from "@dcwt/drift";
import { runDrift } from "./run.js";
import type { ChangedFile, DocWatch } from "./types.js";

const DOC = "AGENTS.md";
const DOC_BODY = [
  "## Route Pattern",
  "route prose",
  "",
  "## Error Handling",
  "error prose",
  "",
  "## Database",
  "database prose",
].join("\n");

function watch(overrides: Partial<DocWatch> = {}): DocWatch {
  return {
    slug: "agents-route-pattern",
    doc: DOC,
    heading: "## Route Pattern",
    watches: ["apps/api/src/"],
    title: "route watch",
    floors: { error: 0.95, warn: 0.75 },
    ...overrides,
  };
}

function change(path: string, diff = "+1"): ChangedFile {
  return { path, diff };
}

function verdict(
  probabilities: Record<string, number>,
  usage: JudgeUsage = { inputTokens: 1, outputTokens: 0 },
  costMillicents = 0,
): JudgeVerdict {
  return { model: "jev-test", probabilities, usage, costMillicents };
}

/** A hand-rolled judge: full control over verdicts, throws and cost. */
function fakeJudge(
  handle: (request: JudgeRequest, call: number) => JudgeVerdict | Promise<JudgeVerdict>,
): Judge {
  let calls = 0;
  return {
    maxStateChars: 70_000,
    async judge(request) {
      calls += 1;
      return handle(request, calls);
    },
  };
}

const readDoc = async () => DOC_BODY;

describe("runDrift", () => {
  it("drops every watch on a doc the diff itself edits (suppression)", async () => {
    const judge = fakeJudge(() => {
      throw new Error("must not be called");
    });

    const summary = await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts"), change(DOC, "+doc edit")],
      readDoc,
    });

    expect(summary).toEqual({
      diagnostics: [],
      skips: [],
      filesLinted: 0,
      totalCostMillicents: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
    });
  });

  it("fires only watches whose prefixes the diff touches", async () => {
    const requests: JudgeRequest[] = [];
    const judge = createStubJudge((request) => {
      requests.push(request);
      return { "agents-database": 0 };
    });

    await runDrift({
      judge,
      watches: [
        watch(),
        watch({
          slug: "agents-database",
          heading: "## Database",
          watches: ["packages/db/src/"],
        }),
      ],
      changes: [change("packages/db/src/schema/x.ts")],
      readDoc,
    });

    expect(requests).toHaveLength(1);
    expect(Object.keys(requests[0]!.questions)).toEqual(["agents-database"]);
  });

  it("batches every watch on one doc into one call, excerpt in instructions", async () => {
    const requests: JudgeRequest[] = [];
    const judge = createStubJudge((request) => {
      requests.push(request);
      return {};
    });

    await runDrift({
      judge,
      watches: [watch(), watch({ slug: "agents-error-handling", heading: "## Error Handling" })],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
    });

    expect(requests).toHaveLength(1);
    expect(Object.keys(requests[0]!.questions).sort()).toEqual([
      "agents-error-handling",
      "agents-route-pattern",
    ]);
    const question = requests[0]!.questions["agents-route-pattern"];
    expect(question).toBeDefined();
    expect(question).toContain("## Route Pattern");
    expect(question).toContain("route prose");
    expect(question).not.toContain("error prose"); // a section, not the doc
    expect(question).toContain("Answer true only if the excerpt would need an edit");
  });

  it("carries the diff as state.changes", async () => {
    // A changed AGENTS.md would suppress the watch before a call happens
    // (the test above), so the doc's own entry never reaches state through
    // this path — the runner's own-path exclusion is defense in depth.
    const states: Array<{ changes: ChangedFile[] }> = [];
    const judge = fakeJudge((request) => {
      states.push(request.state as unknown as { changes: ChangedFile[] });
      return verdict({ "agents-route-pattern": 0 });
    });

    await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts", "+route")],
      readDoc,
    });

    expect(states[0]?.changes).toEqual([
      { path: "apps/api/src/routes/x.ts", diff: "+route" },
    ]);
  });

  it("drops whole files from the end of state until it fits, with a marker", async () => {
    const states: Array<{ changes: ChangedFile[] }> = [];
    const judge = fakeJudge((request) => {
      states.push(request.state as unknown as { changes: ChangedFile[] });
      return verdict({ "agents-route-pattern": 0 });
    });

    // ~120 chars per entry: 500 entries is far over the 50_000 cap.
    const bigDiff = `+${"y".repeat(100)}`;
    const changes = Array.from({ length: 500 }, (_, i) =>
      change(`apps/api/src/routes/file-${i}.ts`, bigDiff),
    );

    await runDrift({
      judge,
      watches: [watch()],
      changes,
      readDoc,
    });

    const stateChangesList = states[0]!.changes;
    const marker = stateChangesList.at(-1)!;
    expect(marker).toEqual({
      path: "…",
      diff: `[${500 - (stateChangesList.length - 1)} files omitted from state]`,
    });
    // Entries were dropped from the end, in order.
    expect(stateChangesList[0]?.path).toBe("apps/api/src/routes/file-0.ts");
    expect(stateChangesList.at(-2)?.path).toBe(
      `apps/api/src/routes/file-${stateChangesList.length - 2}.ts`,
    );
    expect(JSON.stringify(stateChangesList).length).toBeLessThanOrEqual(50_000);
  });

  it("maps p=0.95 to error, 0.8 to warn, 0.5 to silence", async () => {
    const bySlug: Record<string, number> = {
      "agents-route-pattern": 0.95,
      "agents-error-handling": 0.8,
      "agents-database": 0.5,
    };
    const judge = fakeJudge((request) =>
      verdict(
        Object.fromEntries(
          Object.keys(request.questions).map((slug) => [slug, bySlug[slug] ?? 0]),
        ),
      ),
    );

    const summary = await runDrift({
      judge,
      watches: [
        watch(),
        watch({ slug: "agents-error-handling", heading: "## Error Handling" }),
        watch({
          slug: "agents-database",
          heading: "## Database",
          watches: ["packages/db/src/"],
        }),
      ],
      changes: [
        change("apps/api/src/routes/x.ts"),
        change("packages/db/src/schema/y.ts"),
      ],
      readDoc,
    });

    expect(summary.diagnostics).toEqual([
      {
        path: DOC,
        slug: "agents-route-pattern",
        title: "route watch",
        docRef: "## Route Pattern",
        probability: 0.95,
        severity: "error",
      },
      {
        path: DOC,
        slug: "agents-error-handling",
        title: "route watch",
        docRef: "## Error Handling",
        probability: 0.8,
        severity: "warn",
      },
    ]);
  });

  it("a missing section becomes a skip, never an error", async () => {
    const judge = fakeJudge(() => {
      throw new Error("must not be called");
    });

    const summary = await runDrift({
      judge,
      watches: [watch({ heading: "## No Such Heading" })],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
    });

    expect(summary.skips).toEqual([
      { path: DOC, reason: "section not found: ## No Such Heading" },
    ]);
    expect(summary.filesLinted).toBe(0);
  });

  it("a missing doc becomes one skip per watch on it", async () => {
    const judge = fakeJudge(() => {
      throw new Error("must not be called");
    });

    const summary = await runDrift({
      judge,
      watches: [watch(), watch({ slug: "agents-error-handling", heading: "## Error Handling" })],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc: async () => undefined,
    });

    expect(summary.skips).toHaveLength(2);
    expect(summary.skips[0]).toEqual({ path: DOC, reason: `doc not found: ${DOC}` });
  });

  it("retries RATE_LIMIT once, then skips every watch on the doc", async () => {
    let calls = 0;
    const judge = fakeJudge(() => {
      calls += 1;
      throw new JudgeError("RATE_LIMIT", "limited", 429, 0);
    });

    const summary = await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
    });

    expect(calls).toBe(2);
    expect(summary.filesLinted).toBe(0);
    expect(summary.skips).toEqual([{ path: DOC, reason: "RATE_LIMIT: limited" }]);
  });

  it("sums usage and cost across calls", async () => {
    const judge = fakeJudge(() =>
      verdict({ "agents-route-pattern": 0 }, { inputTokens: 100, outputTokens: 5 }, 7),
    );

    const summary = await runDrift({
      judge,
      watches: [watch(), watch({ doc: "docs/OTHER.md", heading: "## Route Pattern", watches: ["apps/api/src/routes/"] })],
      changes: [
        change("apps/api/src/routes/x.ts"),
        change("apps/api/src/routes/sub/y.ts"),
      ],
      readDoc: async (path) => (path === DOC ? DOC_BODY : "## Route Pattern\nother doc"),
    });

    expect(summary.filesLinted).toBe(2); // one call per doc
    expect(summary.usage).toEqual({ inputTokens: 200, outputTokens: 10 });
    expect(summary.totalCostMillicents).toBe(14);
  });

  it("delay is skipped when the retry succeeds", async () => {
    let calls = 0;
    const judge = fakeJudge(() => {
      calls += 1;
      if (calls === 1) throw new JudgeError("RATE_LIMIT", "limited", 429, 0);
      return verdict({ "agents-route-pattern": 0 });
    });

    const summary = await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
    });

    expect(calls).toBe(2);
    expect(summary.filesLinted).toBe(1);
    expect(summary.skips).toEqual([]);
  });
});

describe("runDrift timing", () => {
  it("waits retryAfterMs before the retry", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const judge = fakeJudge(() => {
        calls += 1;
        if (calls === 1) {
          throw new JudgeError("RATE_LIMIT", "limited", 429, 250);
        }
        return verdict({ "agents-route-pattern": 0 });
      });

      const pending = runDrift({
        judge,
        watches: [watch()],
        changes: [change("apps/api/src/routes/x.ts")],
        readDoc,
      });
      // Give the first call's rejection a tick to land, then advance the timer.
      await vi.advanceTimersByTimeAsync(250);
      const summary = await pending;

      expect(summary.filesLinted).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  // watch() floors are 0.95/0.75, so 0.9 sits inside the ±0.1 confirm band.
  it("re-asks a borderline score once and keeps the lower sample", async () => {
    let calls = 0;
    const judge = fakeJudge((_request, call) => {
      calls += 1;
      return verdict({ "agents-route-pattern": call === 2 ? 0.4 : 0.9 });
    });

    const summary = await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
    });

    expect(calls).toBe(2);
    expect(summary.diagnostics).toEqual([]);
  });

  it("opts out of confirmation with confirmNearFloor: false", async () => {
    let calls = 0;
    const judge = fakeJudge(() => {
      calls += 1;
      return verdict({ "agents-route-pattern": 0.9 });
    });

    const summary = await runDrift({
      judge,
      watches: [watch()],
      changes: [change("apps/api/src/routes/x.ts")],
      readDoc,
      confirmNearFloor: false,
    });

    expect(calls).toBe(1);
    expect(summary.diagnostics[0]).toEqual(
      expect.objectContaining({ probability: 0.9, severity: "warn" }),
    );
  });
});

describe("runDrift on a decision record", () => {
  const ADR = "docs/Decisions/0021-tenancy.md";
  const AMENDER = "docs/Decisions/0057-writes.md";
  const record = (status: string) =>
    `# 0021 — Tenancy\n\n- **Status:** ${status}\n\n## Decision\n\nEvery write checks the workspace.\n\n## Why\n\nLeaks.`;
  const adrWatch = (overrides: Partial<DocWatch> = {}): DocWatch => ({
    kind: "adr",
    slug: "adr-0021-tenancy",
    doc: ADR,
    heading: "## Decision",
    watches: ["packages/use-cases/src/"],
    title: "adr watch",
    floors: { error: 1, warn: 0.7 },
    ...overrides,
  });
  const docs = (status: string) => async (path: string) =>
    path === ADR ? record(status) : path === AMENDER ? "# 0057 — Writes\n\n## Decision\n\nAnnotations may be written." : undefined;

  it("asks whether the diff breaches the Decision and its amender, with only the paths it governs", async () => {
    const requests: JudgeRequest[] = [];
    const judge = createStubJudge((request) => {
      requests.push(request);
      return { "adr-0021-tenancy": 0.8 };
    });

    const summary = await runDrift({
      judge,
      watches: [adrWatch({ alsoRead: [AMENDER] })],
      changes: [change("packages/use-cases/src/labels/repository.ts"), change("apps/web/src/x.tsx")],
      readDoc: docs("Accepted (2026-09-02)"),
    });

    const instructions = requests[0]!.questions["adr-0021-tenancy"]!;
    expect(instructions).toContain("Every write checks the workspace.");
    expect(instructions).toContain("Annotations may be written.");
    expect(instructions).not.toContain("Leaks.");
    expect(instructions).toContain("contradict the decision");
    expect((requests[0]!.state as unknown as { changes: ChangedFile[] }).changes.map((c) => c.path)).toEqual([
      "packages/use-cases/src/labels/repository.ts",
    ]);
    // Warn-only: 0.8 is a warning, never an error, while the error floor is 1.
    expect(summary.diagnostics.map((d) => d.severity)).toEqual(["warn"]);
  });

  it("skips a record no longer in force, and never calls", async () => {
    const judge = fakeJudge(() => {
      throw new Error("must not be called");
    });
    const summary = await runDrift({
      judge,
      watches: [adrWatch()],
      changes: [change("packages/use-cases/src/labels/repository.ts")],
      readDoc: docs("Superseded"),
    });
    expect(summary.skips).toEqual([{ path: ADR, reason: "not in force: Superseded" }]);
  });

  it("stays quiet when the diff edits a record that amends it", async () => {
    const judge = fakeJudge(() => {
      throw new Error("must not be called");
    });
    const summary = await runDrift({
      judge,
      watches: [adrWatch({ alsoRead: [AMENDER] })],
      changes: [change("packages/use-cases/src/labels/repository.ts"), change(AMENDER, "+amend")],
      readDoc: docs("Accepted"),
    });
    expect(summary.filesLinted).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { createStubJudge, JudgeError } from "@dcwt/drift";
import type { JudgeRequest } from "@dcwt/drift";
import type { ChangedFile } from "../drift/types.js";
import { gateIncludes } from "./dimensions.js";
import { formatGate, runGate } from "./run.js";

function change(path: string, diff = "+1"): ChangedFile {
  return { path, diff };
}

/** Answers each dimension from the map, 0 for any not named. */
function answering(p: Record<string, number>, seen?: JudgeRequest[]) {
  return createStubJudge((request) => {
    seen?.push(request);
    return Object.fromEntries(
      Object.keys(request.questions).map((id) => [id, p[id] ?? 0]),
    );
  });
}

describe("runGate", () => {
  it("escalates a destructive migration on path rules alone, with no key", async () => {
    const gate = await runGate({
      judge: undefined,
      changes: [
        change("packages/db/drizzle/0030_drop_x.sql", "+ALTER TABLE x DROP COLUMN y;"),
        change("apps/web/src/components/overview/overview-brief.ts"),
      ],
    });

    expect(gate.escalate).toBe(true);
    expect(gate.reasons.map((r) => r.slug)).toEqual(["migration-not-additive", "migration"]);
    expect(gate.skipped).toBe("no API key — path triggers only");
  });

  it("does not call an additive migration destructive", async () => {
    const gate = await runGate({
      judge: undefined,
      changes: [change("packages/db/drizzle/0030_add.sql", "+ALTER TABLE x ADD COLUMN y text;\n-DROP TABLE old;")],
    });

    expect(gate.reasons.map((r) => r.slug)).toEqual(["migration"]);
  });

  it("escalates on a dimension at its floor and names the files its hint picks", async () => {
    const gate = await runGate({
      judge: answering({ tenancy: 0.82, money: 0.3 }),
      changes: [
        change("packages/use-cases/src/labels/create-label/repository.ts"),
        change("apps/web/src/components/labels/labels-copy.ts"),
      ],
    });

    expect(gate.escalate).toBe(true);
    expect(gate.reasons).toEqual([
      {
        kind: "model",
        slug: "tenancy",
        title: "Tenancy",
        probability: 0.82,
        files: ["packages/use-cases/src/labels/create-label/repository.ts"],
      },
    ]);
    expect(gate.probabilities.money).toBe(0.3);
  });

  it("lets a diff below every floor through", async () => {
    const gate = await runGate({
      judge: answering({ money: 0.49 }),
      changes: [change("apps/web/src/components/overview/overview-brief.ts")],
    });

    expect(gate.escalate).toBe(false);
    expect(formatGate(gate)).toContain("no escalation (highest: money p=0.49)");
  });

  it("reads a diff past the cap in batches, risky files first, keeping each dimension's highest answer", async () => {
    const seen: JudgeRequest[] = [];
    const big = "+" + "x".repeat(30_000);
    const judge = createStubJudge((request) => {
      seen.push(request);
      const paths = (request.state as unknown as { changes: { path: string }[] }).changes.map((c) => c.path);
      const money = paths.some((p) => p.includes("sync-transactions")) ? 0.85 : 0.2;
      return Object.fromEntries(
        Object.keys(request.questions).map((id) => [id, id === "money" ? money : 0]),
      );
    });

    const gate = await runGate({
      judge,
      changes: [
        change("apps/web/src/components/a/a-copy.ts", big),
        change("packages/use-cases/src/plaid/sync-transactions/index.ts", big),
      ],
    });

    expect(
      seen.map((r) => (r.state as unknown as { changes: { path: string }[] }).changes.map((c) => c.path)),
    ).toEqual([
      ["packages/use-cases/src/plaid/sync-transactions/index.ts"],
      ["apps/web/src/components/a/a-copy.ts"],
    ]);
    expect(gate.probabilities.money).toBe(0.85);
    expect(gate.reasons.map((r) => r.slug)).toEqual(["money"]);
  });

  it("escalates on size when a diff outruns every batch", async () => {
    const big = "+" + "x".repeat(30_000);
    const changes = Array.from({ length: 10 }, (_, i) => change(`apps/web/src/c${i}.ts`, big));

    const gate = await runGate({ judge: answering({}), changes });

    expect(gate.reasons).toEqual([
      expect.objectContaining({
        kind: "size",
        files: ["apps/web/src/c8.ts", "apps/web/src/c9.ts"],
      }),
    ]);
  });

  it("keeps path triggers when the provider fails", async () => {
    const judge = createStubJudge(() => {
      throw new JudgeError("BAD_REQUEST", "bad", null);
    });

    const gate = await runGate({
      judge,
      changes: [change("apps/api/src/middleware/auth.ts")],
    });

    expect(gate.escalate).toBe(true);
    expect(gate.reasons.map((r) => r.slug)).toEqual(["auth-boundary"]);
    expect(gate.skipped).toBe("BAD_REQUEST: bad");
  });

  it("formats an escalation as the review to run and why", async () => {
    const gate = await runGate({
      judge: answering({ "durable-jobs": 0.9 }),
      changes: [change("apps/api/src/inngest/functions/sync-cron.ts")],
    });

    expect(formatGate(gate).split("\n")[0]).toBe(
      "ESCALATE: /code-review high — focus: Inngest jobs",
    );
  });
});

describe("gateIncludes", () => {
  it.each([
    ["packages/use-cases/src/x/index.ts", true],
    ["packages/db/drizzle/0030_x.sql", true],
    [".github/workflows/ci.yml", true],
    ["packages/use-cases/src/x/index.test.ts", false],
    ["packages/db/drizzle/meta/0030_snapshot.json", false],
    ["apps/web/src/routeTree.gen.ts", false],
    ["docs/as-built.md", false],
  ])("%s → %s", (path, expected) => {
    expect(gateIncludes(path)).toBe(expected);
  });
});

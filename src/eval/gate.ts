// Review-gate eval — the evidence for each dimension's floor.
//
// Usage: npm run eval:gate [-- --replay 150]   (needs AI_DEFAULT_API_KEY)
//
// Two passes. Labelled commits: the gate's questions ask whether a diff
// *touches* a risk, not whether it breaches a rule, so a fix commit in that
// area is a positive for its dimension and a copy or visual fix is a negative
// for all of them. The sweep prints, per dimension, recall on positives and
// false fires on negatives at each floor — pick the highest floor that keeps
// recall at 1.00. Replay: the gate at today's floors over the last N
// first-parent commits on HEAD. The share that escalates is the real test —
// 15–30% is useful; above 50% the gate is noise and agents will ignore it.
//
// Fixtures are live commits (`git diff <sha>^..<sha>`), not stored diffs: main
// is never rewritten, so a sha is as stable as a file.
//
// Baseline (keep updated when floors move):
//   date: 2026-09-27 (Jev via openrouter, --replay 150 ≈ 6¢)
//   labelled: every positive ≥ 0.92, every negative ≤ 0.07 — recall 1.00 at
//     any floor up to 0.9, so floors are set by the replay, not the labels.
//     Hard negative 4ffd5313 (renames) reads money 0.51–0.69, tenancy 0.38.
//   replay at floors 0.5 everywhere: 45/150 (30%), money 24 and tenancy 18
//     firing on web presentation and verb renames. Raised money → 0.8 and
//     tenancy → 0.7: 37/150 (25%) — 21 of them on path triggers or size
//     alone, 28 on the model. The other four stay at 0.5, where a miss costs most.
//   durable-jobs has no labelled positive yet.

import { execFile } from "node:child_process";
import { parseArgs, promisify } from "node:util";
import { createSystemOneJudge } from "@dcwt/drift";
import type { Judge } from "@dcwt/drift";
import { collectDiff, repoRoot } from "../drift/collect-diff.js";
import { dimensions, gateIncludes } from "../gate/dimensions.js";
import { runGate } from "../gate/run.js";
import type { GateResult } from "../gate/run.js";

const execFileAsync = promisify(execFile);
const SWEEP = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const CONCURRENCY = 6;
const ROOT = await repoRoot(process.cwd());

interface Labelled {
  sha: string;
  why: string;
  /** Dimensions this commit is a positive for; "none" makes it a negative for all. */
  positive: readonly string[] | "none";
  /** Extra negatives on a commit that is positive elsewhere (a hard negative). */
  negative?: readonly string[] | undefined;
}

const LABELLED: readonly Labelled[] = [
  { sha: "7605e26e", why: "heads-up relink scoped to the workspace", positive: ["tenancy"] },
  { sha: "adb92dbd", why: "encrypt brief_elaborations at rest", positive: ["auth-secrets"] },
  { sha: "273a87e8", why: "Plaid client error classes", positive: ["money-events"] },
  { sha: "261b539d", why: "a claimed transfer counts as spend", positive: ["money"] },
  { sha: "04abda49", why: "30-day sweep of brief_elaborations", positive: ["data-lifecycle"] },
  { sha: "e9d9f296", why: "Clerk client needs its publishable key", positive: ["auth-secrets"] },
  { sha: "65cdf4b3", why: "web copy: one word per thing", positive: "none" },
  { sha: "289d6c13", why: "entry hover drew half a card", positive: "none" },
  { sha: "2fde0362", why: "marketing masthead in Safari", positive: "none" },
  {
    sha: "4ffd5313",
    why: "32 repository files renamed — right paths, same filters",
    positive: [],
    negative: ["tenancy", "data-lifecycle"],
  },
];

async function gateFor(judge: Judge, sha: string): Promise<GateResult> {
  const changes = await collectDiff({
    base: `${sha}^..${sha}`,
    cwd: ROOT,
    include: gateIncludes,
  });
  return runGate({ judge, changes });
}

async function pool<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]!);
      }
    }),
  );
  return out;
}

async function labelledPass(judge: Judge): Promise<number> {
  const results = await pool(LABELLED, (l) => gateFor(judge, l.sha));
  let cost = 0;

  console.log("Labelled commits (p per dimension; * = positive, - = negative):\n");
  console.log(["sha     ", ...dimensions.map((d) => d.slug.padStart(14))].join(" "));
  LABELLED.forEach((l, i) => {
    const gate = results[i]!;
    cost += gate.totalCostMillicents;
    const cells = dimensions.map((d) => {
      const p = gate.probabilities[d.slug];
      const mark = isPositive(l, d.slug) ? "*" : isNegative(l, d.slug) ? "-" : " ";
      return `${p === undefined ? "  —" : p.toFixed(2)}${mark}`.padStart(14);
    });
    console.log([l.sha, ...cells].join(" ") + `  ${l.why}${gate.skipped ? ` [${gate.skipped}]` : ""}`);
  });

  console.log("\nFloor sweep (recall on positives / false fires on negatives):\n");
  for (const d of dimensions) {
    const pos = LABELLED.flatMap((l, i) => (isPositive(l, d.slug) ? [results[i]!.probabilities[d.slug] ?? 0] : []));
    const neg = LABELLED.flatMap((l, i) => (isNegative(l, d.slug) ? [results[i]!.probabilities[d.slug] ?? 0] : []));
    const cells = SWEEP.map((f) => {
      const recall = pos.length ? pos.filter((p) => p >= f).length / pos.length : NaN;
      const fires = neg.filter((p) => p >= f).length;
      return `${f.toFixed(1)}: R ${Number.isNaN(recall) ? " — " : recall.toFixed(2)} FP ${fires}/${neg.length}`;
    });
    console.log(`${d.slug.padEnd(15)} (floor ${d.floor})  ${cells.join("  ")}`);
  }
  return cost;
}

function isPositive(l: Labelled, slug: string): boolean {
  return l.positive !== "none" && l.positive.includes(slug);
}

function isNegative(l: Labelled, slug: string): boolean {
  return l.positive === "none" || (l.negative?.includes(slug) ?? false);
}

async function replayPass(judge: Judge, count: number): Promise<number> {
  const { stdout } = await execFileAsync(
    "git",
    ["log", "--first-parent", "--format=%h %s", `-${count}`, "HEAD"],
    { cwd: ROOT },
  );
  const commits = stdout.trim().split("\n").map((line) => {
    const [sha, ...subject] = line.split(" ");
    return { sha: sha!, subject: subject.join(" ") };
  });
  const results = await pool(commits, (c) => gateFor(judge, c.sha));

  let cost = 0;
  const byKind = { trigger: 0, model: 0, size: 0 };
  const byDimension = new Map<string, number>();
  let escalated = 0;
  console.log(`\nReplay of the last ${commits.length} first-parent commits at today's floors:\n`);
  commits.forEach((c, i) => {
    const gate = results[i]!;
    cost += gate.totalCostMillicents;
    if (!gate.escalate) return;
    escalated += 1;
    for (const kind of new Set(gate.reasons.map((r) => r.kind))) byKind[kind] += 1;
    for (const r of gate.reasons) byDimension.set(r.slug, (byDimension.get(r.slug) ?? 0) + 1);
    const why = gate.reasons.map((r) => r.slug).join(", ");
    console.log(`  ${c.sha}  ${why.padEnd(40)} ${c.subject.slice(0, 70)}`);
  });

  const rate = commits.length ? escalated / commits.length : 0;
  console.log(
    `\n${escalated}/${commits.length} escalate (${(rate * 100).toFixed(0)}%) — ` +
      `by trigger ${byKind.trigger}, by model ${byKind.model}, by size ${byKind.size}`,
  );
  console.log(
    "  " +
      [...byDimension.entries()]
        .sort(([, a], [, b]) => b - a)
        .map(([slug, n]) => `${slug} ${n}`)
        .join(" · "),
  );

  console.log("\nReplay commits at or above each floor, per dimension:\n");
  for (const d of dimensions) {
    const cells = SWEEP.map((f) => {
      const n = results.filter((g) => (g.probabilities[d.slug] ?? 0) >= f).length;
      return `${f.toFixed(1)}: ${String(n).padStart(3)}`;
    });
    console.log(`${d.slug.padEnd(15)} (floor ${d.floor})  ${cells.join("  ")}`);
  }
  const triggered = results.filter((g) => g.reasons.some((r) => r.kind !== "model")).length;
  console.log(`\npath triggers and size alone: ${triggered}/${commits.length}`);
  return cost;
}

async function main(): Promise<number> {
  const args = parseArgs({ options: { replay: { type: "string", default: "0" } } });
  const replay = Number(args.values.replay);

  const apiKey = process.env.AI_DEFAULT_API_KEY ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    process.stderr.write("eval:gate: set AI_DEFAULT_API_KEY (direnv loads it from .envrc)\n");
    return 2;
  }
  const judge = createSystemOneJudge({ apiKey, model: process.env.AI_MODEL_SYSTEM_ONE });

  let cost = await labelledPass(judge);
  if (replay > 0) cost += await replayPass(judge, replay);
  console.log(`\n${(cost / 1000).toFixed(1)}¢`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`eval:gate: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  },
);

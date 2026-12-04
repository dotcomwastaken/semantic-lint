// Drift eval — the evidence for every watch's floors.
//
// Usage: npm run eval:drift   (needs AI_DEFAULT_API_KEY)
//
// The labeling trick: a commit that updates AGENTS.md alongside code gives
// both labels — the code diff paired with the pre-update excerpt (violating:
// the drift the commit was fixing existed) and with the post-update excerpt
// (compliant: the doc was updated for it).
//
// Mining recipe (commands as run 2026-09-26):
//   git log --oneline -30 -- AGENTS.md          # pick commits that also changed code
//   git show <sha> --stat                        # confirm the code paths
//   git show <sha>^:AGENTS.md                    # pre excerpt (violating side)
//   git show <sha>:AGENTS.md                     # post excerpt (compliant side)
//   git show <sha> -- <code paths>               # change.diff, trimmed to relevant files
// Fixture layout: fixtures-drift/<slug>/{violating,compliant}/<name>/{change.diff,excerpt.md};
// excerpt.md includes the heading line (the stub readDoc returns it as the whole doc).
//
// Baseline (fill in on the first live run, then keep updated when floors move):
//   date: 2026-09-26 (first live run — Jev via openrouter, 32 calls ≈ 0.3¢)
//   per-watch precision/recall at the configured error floor:
//     agents-use-case-pattern   0.50: P 1.00 R 0.33 (the other two pairs are
//       additive commits — kept as no-fire checks; ab588924 is the corrective
//       chain: code added mail/send-email schemas-less, doc generalized only
//       in the later docs-only 50ff9995, so both excerpt sides come from there)
//     agents-service-injection  0.70: P 1.00 R 0.50 (a779d9ad additive)
//     agents-error-handling     0.80: P 1.00 R 1.00 (one pair only — ab588924
//       is the sole Error Handling commit in AGENTS.md history with code)
//     agents-web-app            0.60: P 1.00 R 0.50 (79b0f13a additive)
//   dropped at this baseline, per the spec's drop provision: repository-
//   pattern, route-pattern, database, migrations, background-jobs, testing,
//   marketing (additive-only doc history — no corrective pair exists to set a
//   floor from); ai-providers (its only corrective history is 2449c80f's pure
//   R100 file moves, which the question's internal-refactor carve-out rightly
//   refuses — violating 0.49 vs compliant 0.17 never separates in the sweep).
//
//   date: 2026-09-30 (decision records — src/drift/adr-watches.ts; fixtures
//   are fix commits reversed (violating: `git show -R`, headers rewritten to
//   a/ b/) and the fix itself (compliant), plus corrupted MCP tools)
//     adr-0014-field-encryption      warn 0.6:  violating 0.71, compliant 0.34
//     adr-0042-plaid-failure-classes warn 0.45: violating 0.51, compliant 0.20
//     adr-0054-mcp-surface           warn 0.5:  violating 0.71–0.92, compliant 0.13
//     dropped: adr-0021-tenancy — forward fix 0.68 over both reversed (0.49, 0.60).
//   All warn-only (error 1). Replay of the last 150 first-parent commits: asked
//   on 27 (0014 ×11, 0042 ×12, 0054 ×4), fired on none (5.9¢ with the section
//   watches, which fired 29 times).
//
// Exit code 1 when any watch scores < 0.8 precision at its error floor (a
// warn-only watch, error floor 1, is exempt).

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createSystemOneJudge } from "@dcwt/drift";
import { runDrift } from "../drift/run.js";
import type { ChangedFile, DocWatch } from "../drift/types.js";
import { adrWatches } from "../drift/adr-watches.js";
import { watches as sectionWatches } from "../drift/watches.js";
import { fixturesRoot } from "./fixtures-root.js";

const watches = [...sectionWatches, ...adrWatches];

const SWEEP = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95];

interface Fixture {
  /** `${polarity}/${name}` — the sha alone collides between a pair's two sides. */
  key: string;
  name: string;
  changes: ChangedFile[];
  excerpt: string;
  violating: boolean;
}

/** Splits one multi-file unified diff into per-file entries, path from the b-side. */
function parseDiff(diff: string): ChangedFile[] {
  const changes: ChangedFile[] = [];
  const sections = diff.split(/^(?=diff --git )/m);
  for (const section of sections) {
    const header = section.match(/^diff --git a\/(\S+) b\/(\S+)/);
    if (!header) continue;
    changes.push({ path: header[2]!, diff: section });
  }
  return changes;
}

async function loadFixtures(watch: DocWatch): Promise<Fixture[]> {
  const root = join(fixturesRoot(), "fixtures-drift", watch.slug);
  const fixtures: Fixture[] = [];
  for (const label of ["violating", "compliant"] as const) {
    const dir = join(root, label);
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      continue; // no fixtures for this polarity
    }
    for (const name of names.sort()) {
      const [diff, excerpt] = await Promise.all([
        readFile(join(dir, name, "change.diff"), "utf8"),
        readFile(join(dir, name, "excerpt.md"), "utf8"),
      ]);
      fixtures.push({
        key: `${label}/${name}`,
        name,
        changes: parseDiff(diff),
        excerpt,
        violating: label === "violating",
      });
    }
  }
  return fixtures;
}

function precisionRecall(
  probabilities: Map<string, number>,
  fixtures: Fixture[],
  floor: number,
): { precision: number | null; recall: number | null } {
  let truePositive = 0;
  let falsePositive = 0;
  let violating = 0;
  for (const fixture of fixtures) {
    const p = probabilities.get(fixture.key) ?? 0;
    const fired = p >= floor;
    if (fixture.violating) {
      violating += 1;
      if (fired) truePositive += 1;
    } else if (fired) {
      falsePositive += 1;
    }
  }
  const fired = truePositive + falsePositive;
  return {
    precision: fired === 0 ? null : truePositive / fired,
    recall: violating === 0 ? null : truePositive / violating,
  };
}

function fmt(value: number | null): string {
  return value === null ? "  n/a" : value.toFixed(2);
}

async function main(): Promise<number> {
  const apiKey =
    process.env.AI_DEFAULT_API_KEY ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    process.stderr.write(
      "eval: set AI_DEFAULT_API_KEY (direnv loads it from .envrc)\n",
    );
    return 2;
  }

  const judge = createSystemOneJudge({
    apiKey,
    model: process.env.AI_MODEL_SYSTEM_ONE,
  });

  let totalCostMillicents = 0;
  let anyBelowBar = false;

  for (const watch of watches) {
    const fixtures = await loadFixtures(watch);
    if (fixtures.length === 0) continue;

    // Floors at 0 make every probability a diagnostic, so the sweep sees
    // all. Confirmation stays off — same as the lint eval: floors calibrate
    // the raw single-sample distribution.
    const zeroed: DocWatch = { ...watch, floors: { error: 0, warn: 0 } };
    const probabilities = new Map<string, number>();
    for (const fixture of fixtures) {
      const summary = await runDrift({
        judge,
        watches: [zeroed],
        changes: fixture.changes,
        // The fixture is the watched doc; an amender an ADR reads is the live file.
        readDoc: async (path) =>
          path === watch.doc
            ? fixture.excerpt
            : readFile(join(import.meta.dirname, "..", "..", "..", "..", path), "utf8").catch(() => undefined),
        confirmNearFloor: false,
      });
      totalCostMillicents += summary.totalCostMillicents;
      if (summary.filesLinted !== 1 || summary.skips.length > 0) {
        process.stderr.write(
          `eval: ${watch.slug}/${fixture.name} linted ${summary.filesLinted}/1` +
            ` (${summary.skips.length} skipped) — the fixture's diff paths no longer match the watch prefixes\n`,
        );
        return 2;
      }
      probabilities.set(
        fixture.key,
        summary.diagnostics.find((d) => d.slug === watch.slug)?.probability ?? 0,
      );
    }

    const violating = fixtures.filter((f) => f.violating).length;
    const compliant = fixtures.length - violating;
    console.log(
      `${watch.slug} — ${fixtures.length} fixtures (${violating} violating, ${compliant} compliant)`,
    );
    const atFloors = precisionRecall(probabilities, fixtures, watch.floors.error);
    console.log(
      `  at error floor ${watch.floors.error}: precision ${fmt(atFloors.precision)}, recall ${fmt(atFloors.recall)}`,
    );
    // A warn-only watch (error floor 1) fails no build, so it has no
    // error-floor precision to be held to.
    if (watch.floors.error < 1 && (atFloors.precision === null || atFloors.precision < 0.8)) {
      anyBelowBar = true;
    }
    console.log("  floor  precision  recall");
    for (const floor of SWEEP) {
      const { precision, recall } = precisionRecall(probabilities, fixtures, floor);
      console.log(`  ${floor.toFixed(2).padEnd(7)}${fmt(precision).padEnd(11)}${fmt(recall)}`);
    }
    for (const fixture of fixtures) {
      console.log(`    p=${probabilities.get(fixture.key)}  ${fixture.violating ? "V" : "C"}  ${fixture.key}`);
    }
    console.log();
  }

  console.log(`total cost: ${(totalCostMillicents / 1000).toFixed(1)}¢`);
  return anyBelowBar ? 1 : 0;
}

main().then(
  (code) => {
    process.exit(code);
  },
  (err) => {
    process.stderr.write(`eval: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  },
);

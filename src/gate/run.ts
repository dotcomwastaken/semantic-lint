import type { Judge } from "@dcwt/drift";
import { askWithRetry, skipReason } from "../ask.js";
import type { ChangedFile } from "../drift/types.js";
import { dimensions as defaultDimensions, triggers as defaultTriggers } from "./dimensions.js";
import type { GateDimension, GateTrigger } from "./dimensions.js";

const STATE_CAP = 50_000;
// ≈1¢ at the cap; a diff past it is escalated on size.
const MAX_BATCHES = 8;

const APP =
  "Each entry in `changes` is a unified diff of one file in Finn, a multi-tenant " +
  "budgeting app: a Hono API over Drizzle/Postgres, Inngest background jobs, Plaid " +
  "bank sync, Stripe billing, and a TanStack web app. Every row belongs to one " +
  "household's workspace.";

export interface GateReason {
  kind: "trigger" | "model" | "size";
  slug: string;
  title: string;
  files: string[];
  probability?: number | undefined;
}

export interface GateResult {
  escalate: boolean;
  reasons: GateReason[];
  /** Every dimension's answer, escalating or not — what the eval reads. */
  probabilities: Record<string, number>;
  /** Why the model was not asked; path triggers still ran. */
  skipped?: string | undefined;
  totalCostMillicents: number;
}

/**
 * Riskier files first, so a diff too big to read whole drops the files least
 * worth reading. Stable within each group, so diff order survives.
 */
function byRisk(
  changes: readonly ChangedFile[],
  dimensions: readonly GateDimension[],
): ChangedFile[] {
  const risky = (change: ChangedFile) => dimensions.some((d) => d.hint.test(change.path));
  return [...changes.filter(risky), ...changes.filter((change) => !risky(change))];
}

type Entry = { path: string; diff: string };

/** Packs files into as many states as it takes, up to MAX_BATCHES; the rest go unread. */
function batch(changes: readonly ChangedFile[]): { batches: Entry[][]; unread: string[] } {
  const batches: Entry[][] = [];
  let current: Entry[] = [];
  let size = 2;
  const unread: string[] = [];
  for (const change of changes) {
    const entry = { path: change.path, diff: change.diff };
    const cost = JSON.stringify(entry).length + 1;
    if (current.length > 0 && size + cost > STATE_CAP) {
      batches.push(current);
      current = [];
      size = 2;
    }
    if (batches.length === MAX_BATCHES) {
      unread.push(change.path);
      continue;
    }
    current.push(entry);
    size += cost;
  }
  if (current.length > 0 && batches.length < MAX_BATCHES) batches.push(current);
  return { batches, unread };
}

/**
 * Decides whether a diff warrants a deep review. Path triggers run first and
 * need no model; then every dimension is asked of each batch of the diff, and
 * a dimension's answer is its highest across batches. The gate only routes —
 * a false escalation costs one extra review, so it never re-asks.
 */
export async function runGate(options: {
  judge: Judge | undefined;
  changes: readonly ChangedFile[];
  triggers?: readonly GateTrigger[] | undefined;
  dimensions?: readonly GateDimension[] | undefined;
}): Promise<GateResult> {
  const triggers = options.triggers ?? defaultTriggers;
  const dimensions = options.dimensions ?? defaultDimensions;
  const { judge, changes } = options;

  const reasons: GateReason[] = [];
  for (const trigger of triggers) {
    const files = changes.filter(trigger.test).map((change) => change.path);
    if (files.length > 0) {
      reasons.push({ kind: "trigger", slug: trigger.slug, title: trigger.title, files });
    }
  }

  const result = (extra: Partial<GateResult>): GateResult => ({
    escalate: reasons.length > 0,
    reasons,
    probabilities: {},
    totalCostMillicents: 0,
    ...extra,
  });

  if (changes.length === 0) return result({});
  if (!judge) return result({ skipped: "no API key — path triggers only" });

  const { batches, unread } = batch(byRisk(changes, dimensions));
  if (unread.length > 0) {
    reasons.push({
      kind: "size",
      slug: "too-large",
      title: `Diff too large to judge whole (${unread.length} of ${changes.length} files unread)`,
      files: unread,
    });
  }

  const questions: Record<string, string> = Object.fromEntries(
    dimensions.map((dimension) => [dimension.slug, dimension.question]),
  );
  const settled = await Promise.allSettled(
    batches.map((entries) => {
      // JudgeState wants path/content; the diff batch rides under `changes`.
      const state = { path: "diff", content: "", app: APP, changes: entries };
      return askWithRetry(judge, { state, questions });
    }),
  );

  const probabilities: Record<string, number> = {};
  let totalCostMillicents = 0;
  const failures: string[] = [];
  for (const outcome of settled) {
    if (outcome.status === "rejected") {
      failures.push(skipReason(outcome.reason));
      continue;
    }
    const verdict = outcome.value;
    totalCostMillicents += verdict.costMillicents;
    for (const dimension of dimensions) {
      const p = verdict.probabilities[dimension.slug];
      if (p === undefined) continue;
      probabilities[dimension.slug] = Math.max(probabilities[dimension.slug] ?? 0, p);
    }
  }

  for (const dimension of dimensions) {
    const p = probabilities[dimension.slug];
    if (p === undefined || p < dimension.floor) continue;
    reasons.push({
      kind: "model",
      slug: dimension.slug,
      title: dimension.title,
      probability: p,
      files: changes.filter((c) => dimension.hint.test(c.path)).map((c) => c.path),
    });
  }

  const skipped =
    failures.length === 0
      ? undefined
      : failures.length === batches.length
        ? failures[0]
        : `${failures.length} of ${batches.length} batches unanswered (${failures[0]})`;
  return result({ probabilities, totalCostMillicents, skipped });
}

const MAX_FILES_SHOWN = 4;

export function formatGate(gate: GateResult): string {
  const cents = `${(gate.totalCostMillicents / 1000).toFixed(2)}¢`;
  const lines: string[] = [];
  if (gate.escalate) {
    const focus = gate.reasons.map((r) => r.title.split(" (")[0]).join("; ");
    lines.push(`ESCALATE: /code-review high — focus: ${focus}`);
    for (const reason of gate.reasons) {
      const p = reason.probability !== undefined ? ` (p=${reason.probability.toFixed(2)})` : "";
      const shown = reason.files.slice(0, MAX_FILES_SHOWN).join(", ");
      const more =
        reason.files.length > MAX_FILES_SHOWN
          ? ` +${reason.files.length - MAX_FILES_SHOWN} more`
          : "";
      lines.push(`  ${reason.kind.padEnd(7)} ${reason.title}${p}${shown ? ` — ${shown}${more}` : ""}`);
    }
  } else {
    const top = Object.entries(gate.probabilities).sort(([, a], [, b]) => b - a)[0];
    lines.push(
      `review-gate: no escalation${top ? ` (highest: ${top[0]} p=${top[1].toFixed(2)})` : ""}`,
    );
  }
  if (gate.skipped) lines.push(`  model skipped: ${gate.skipped}`);
  lines.push(`  ${cents}`);
  return lines.join("\n");
}

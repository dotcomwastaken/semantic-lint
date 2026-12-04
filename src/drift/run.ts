import type { Judge, JudgeVerdict } from "@dcwt/drift";
import { askWithRetry, skipReason } from "../ask.js";
import type { Diagnostic, FileSkip, LintSummary } from "../types.js";
import { adrExcerpt, adrStatus } from "./adr.js";
import { extractSection } from "./sections.js";
import type { ChangedFile, DocWatch } from "./types.js";

// Duplicated with run.ts's CONFIRM_BAND rather than shared: the lint runner is
// stable in production and keeps its own copy. A borderline score is re-asked
// once and keeps the lower sample, so a shaky near-floor verdict demotes
// instead of flickering a build red (see run.ts).
const CONFIRM_BAND = 0.1;

const STATE_CAP = 50_000;
// Room reserved for the omission marker so the final state, marker included,
// stays under the cap.
const MARKER_SLACK = 60;

const DRIFT_QUESTION =
  "The documentation excerpt above states rules about this area. The unified " +
  "diffs in `state.changes` modify files it covers. Does any change make a " +
  "statement in the excerpt false, or incomplete in a way that misleads a " +
  "reader? Internal refactors that preserve every stated contract, and changes " +
  "the excerpt says nothing about, are NOT drift. Answer true only if the " +
  "excerpt would need an edit to stay accurate.";

const ADR_QUESTION =
  "The decision record above is in force. The unified diffs in `state.changes` " +
  "modify code it governs. Does any change contradict the decision: add code that " +
  "does what the decision rules out, or remove, bypass or weaken something it " +
  "requires? Changes the decision says nothing about, refactors that keep it true, " +
  "and file paths in the record that have since moved are NOT contradictions. " +
  "Answer true only if merging this diff would leave the code in breach of the " +
  "decision as written.";

/**
 * The watch-relevant subset of the diff as the judge's state: the doc's own
 * entry excluded, whole files dropped from the end until the serialized list
 * fits the cap, an omission marker noting how many went.
 */
function stateChanges(
  doc: string,
  changes: readonly ChangedFile[],
): { path: string; diff: string }[] {
  const entries = changes
    .filter((change) => change.path !== doc)
    .map((change) => ({ path: change.path, diff: change.diff }));
  let omitted = 0;
  while (
    entries.length > 0 &&
    JSON.stringify(entries).length + MARKER_SLACK > STATE_CAP
  ) {
    entries.pop();
    omitted += 1;
  }
  if (omitted > 0) {
    entries.push({ path: "…", diff: `[${omitted} files omitted from state]` });
  }
  return entries;
}

/**
 * Judges the PR diff against the watched doc sections: all triggered watches
 * on one doc batch into a single judge call, answers mapped to diagnostics
 * through per-watch floors. Output is the shared `LintSummary`, so report.ts
 * renders it unchanged.
 */
export async function runDrift(options: {
  judge: Judge;
  watches: readonly DocWatch[];
  changes: ChangedFile[];
  readDoc: (path: string) => Promise<string | undefined>; // injected; tests use a map
  confirmNearFloor?: boolean | undefined;
}): Promise<LintSummary> {
  const { judge, watches, changes, readDoc } = options;
  const confirmNearFloor = options.confirmNearFloor ?? true;

  // Suppression (v1 rule): a PR that already edits the doc is a PR where a
  // human is reviewing the prose — the gate's job is catching the PR that
  // *didn't* touch it.
  // An ADR is suppressed by an edit to itself or to a record that amends it.
  const edited = (doc: string) => changes.some((change) => change.path === doc);
  const triggered = watches.filter(
    (watch) =>
      !edited(watch.doc) &&
      !(watch.alsoRead ?? []).some(edited) &&
      watch.watches.some((prefix) =>
        changes.some((change) => change.path.startsWith(prefix)),
      ),
  );

  const diagnostics: Diagnostic[] = [];
  const skips: FileSkip[] = [];
  let filesLinted = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let totalCostMillicents = 0;

  if (triggered.length === 0) {
    return {
      diagnostics,
      skips,
      filesLinted,
      totalCostMillicents,
      usage: { inputTokens, outputTokens },
    };
  }

  const byDoc = new Map<string, DocWatch[]>();
  for (const watch of triggered) {
    const list = byDoc.get(watch.doc) ?? [];
    list.push(watch);
    byDoc.set(watch.doc, list);
  }

  for (const [doc, docWatches] of byDoc) {
    const markdown = await readDoc(doc);
    if (markdown === undefined) {
      skips.push(
        ...docWatches.map(() => ({ path: doc, reason: `doc not found: ${doc}` })),
      );
      continue;
    }

    const questions: Record<string, string> = {};
    const asked: DocWatch[] = [];
    for (const watch of docWatches) {
      if (watch.kind === "adr") {
        // A superseded or deprecated record decides nothing any more.
        const status = adrStatus(markdown);
        if (status !== "Accepted") {
          skips.push({ path: doc, reason: `not in force: ${status ?? "no status"}` });
          continue;
        }
        const amenders = await Promise.all((watch.alsoRead ?? []).map(readDoc));
        const excerpt = adrExcerpt(
          markdown,
          amenders.filter((m): m is string => m !== undefined),
        );
        if (excerpt === undefined) {
          skips.push({ path: doc, reason: "no Decision section" });
          continue;
        }
        questions[watch.slug] = `${excerpt}\n\n${ADR_QUESTION}`;
        asked.push(watch);
        continue;
      }
      const section = extractSection(markdown, watch.heading);
      if (section === undefined) {
        // A doc restructure must never fail the build.
        skips.push({ path: doc, reason: `section not found: ${watch.heading}` });
        continue;
      }
      questions[watch.slug] = `${section}\n\n${DRIFT_QUESTION}`;
      asked.push(watch);
    }
    if (asked.length === 0) continue;

    // A decision record reads only the paths it governs, so a mega-commit's
    // unrelated files never crowd its own out of the state.
    const governed = asked.every((w) => w.kind === "adr")
      ? changes.filter((c) => asked.some((w) => w.watches.some((p) => c.path.startsWith(p))))
      : changes;
    // JudgeState wants path/content; the diff list rides beside them as it
    // always has, under `changes`.
    const state = { path: doc, content: "", changes: stateChanges(doc, governed) };
    const request = { state, questions };

    let verdict: JudgeVerdict;
    try {
      verdict = await askWithRetry(judge, request);
    } catch (err) {
      skips.push(...asked.map(() => ({ path: doc, reason: skipReason(err) })));
      continue;
    }

    filesLinted += 1;
    inputTokens += verdict.usage.inputTokens;
    outputTokens += verdict.usage.outputTokens;
    totalCostMillicents += verdict.costMillicents;

    const scored: { watch: DocWatch; p: number }[] = [];
    for (const watch of asked) {
      const p = verdict.probabilities[watch.slug];
      if (p === undefined) continue;
      scored.push({ watch, p });
    }

    const borderline = confirmNearFloor
      ? scored.filter(
          ({ watch, p }) =>
            Math.abs(p - watch.floors.error) <= CONFIRM_BAND ||
            Math.abs(p - watch.floors.warn) <= CONFIRM_BAND,
        )
      : [];
    if (borderline.length > 0) {
      const confirmQuestions: Record<string, string> = {};
      for (const { watch } of borderline) {
        confirmQuestions[watch.slug] = questions[watch.slug]!;
      }
      try {
        const second = await judge.judge({ state, questions: confirmQuestions });
        inputTokens += second.usage.inputTokens;
        outputTokens += second.usage.outputTokens;
        totalCostMillicents += second.costMillicents;
        for (const entry of borderline) {
          const p = second.probabilities[entry.watch.slug];
          if (p !== undefined) {
            entry.p = Math.min(entry.p, p);
          }
        }
      } catch {
        // One unconfirmed sample beats none: the first answer stands.
      }
    }

    for (const { watch, p } of scored) {
      let severity: "error" | "warn";
      if (p >= watch.floors.error) severity = "error";
      else if (p >= watch.floors.warn) severity = "warn";
      else continue;
      diagnostics.push({
        path: watch.doc,
        slug: watch.slug,
        title: watch.title,
        docRef: watch.heading,
        probability: p,
        severity,
      });
    }
  }

  return {
    diagnostics,
    skips,
    filesLinted,
    totalCostMillicents,
    usage: { inputTokens, outputTokens },
  };
}

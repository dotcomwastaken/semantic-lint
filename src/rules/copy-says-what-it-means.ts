import type { LintRule } from "../types.js";

/**
 * Graded against what a brief renders, not its source: `--copy` feeds each
 * page opening a test produced (apps/web/src/test/harvest-copy.ts) as a
 * `#standfirst/` unit. The head may be plain when the lede carries the
 * verdict ("August is done." / "Less went out than the plan allowed for."),
 * so the whole opening is judged, never the head alone.
 */
export const copySaysWhatItMeans: LintRule = {
  slug: "copy-says-what-it-means",
  title: "A page opening restates its figures without saying what they mean",
  docRef: "AGENTS.md \"Who this is for\" premise 1, design-system.md §5.1",
  // The first look comes before any plan or earlier month: there is no norm
  // yet for a verdict to measure against (ADR 0104), and asked in the
  // question the exemption did not hold — excluded by path instead.
  appliesTo: (path) =>
    path.includes("#standfirst/") && !path.startsWith("apps/web/src/components/onboarding/first-look-brief.ts"),
  context: `A figure never appears without a sentence, and the sentence is a verdict a
person can act on, not a restatement of the number. "Twelve charges still need a
category", never "12 uncategorized".`,
  question: () =>
    (
      `state.content is the opening of one page in a budgeting app for a person who ` +
        `has never budgeted — "head" (a sentence) or "figure" with its "hint", then ` +
        `Finn's "lede", the figures on the "facts" rule, and the one "move". Does the ` +
        `opening only report quantities — every sentence in the head, hint and lede ` +
        `a restatement of an amount, a total, a date or a comparison of two numbers ` +
        `("August cost $1,800.00.", "Spending came to $9,825 against $4,650 planned.", ` +
        `"You ended at $1,800. That is where the balance sat on Jul 20.") — so that ` +
        `nothing tells the reader whether things are fine, not fine, on track, or ` +
        `need them? A sentence built around a figure is fine when it says what the ` +
        `figure means ("You're $212 under where the plan expected by now.", "Your ` +
        `plan fits, with about $233 a month to spare.", "Less went out than the plan ` +
        `allowed for.", "You make it to payday.", "Food and drink took a third of ` +
        `what you spent, $224 more than in August."). Openings about the bank's state ` +
        `("I'm behind on your bank.") and first-run openings ("No labels yet.") are ` +
        `NOT violations. Answer true only if the reader is left to judge the numbers ` +
        `themselves.`
    ),
  // Warn-only until the descriptive destinations were ruled on and rewritten
  // (ADR 0104). Error sits above every real opening yet seen (≤ 0.70, and
  // that one flickered): a red main blocks the deploy, so only an unmistakable
  // restatement fails it. The warn band starts above the sync-gate openings (≤ 0.61).
  canonicalPath: (stem) => `apps/web/src/components/page/page-brief.ts#standfirst/pageBrief/${stem}`,
  floors: { error: 0.8, warn: 0.65 },
};

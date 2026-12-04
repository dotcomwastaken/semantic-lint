import type { LintRule } from "../types.js";

export const webFigureNeedsVerdict: LintRule = {
  slug: "web-figure-needs-verdict",
  title: "A figure appears without a verdict sentence",
  docRef: "design-system.md §5.1 + AGENTS.md premise 1",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/routes/") && path.endsWith(".tsx"),
  context: `A figure never appears without a sentence, and the sentence is a verdict a
person can act on, not a restatement of the number (premise 1). A headline is one
declarative sentence with a full stop; the lede reframes, it never repeats; one
idea per sentence, and the sentence says what it means rather than what it is —
"Twelve charges still need a line", never "12 uncategorized". Figures leave the
sentence where they can: a figure stays in prose only when the sentence is about
it.`,
  question: (file) =>
    (
      `Does the page component in file "${file.path}" render a money or count ` +
        `figure (a Stat, an amount, a count) without a sentence beside or under it ` +
        `that gives the figure a verdict a reader can act on? Answer true only if a ` +
        `bare figure stands alone as data — not if the figure is the standfirst's ` +
        `head with its byline and lede beneath, not if a sentence names what the ` +
        `figure means, and not inside loading skeletons, empty states or ` +
        `presentational primitives.`
    ),
  canonicalPath: (stem) => `apps/web/src/routes/_authed/$workspaceId/${stem}.tsx`,
  floors: { error: 0.95, warn: 0.7 },
};

import type { LintRule } from "../types.js";

export const webPageSingleHead: LintRule = {
  slug: "web-page-single-head",
  title: "A page leads with both a sentence and a figure",
  docRef: "design-system.md §5.3, ADR 0075",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/routes/") && path.endsWith(".tsx"),
  context: `Every page opens on the same block: dateline, head, byline and lede, fact
rule. The head is the only part that differs — a sentence, or a figure. The head
is the page's one loud thing, and a page has exactly one: a figure-led page has
no headline anywhere, and a sentence-led one has no hero figure. The copy is
StandfirstCopy, a union of SentenceStandfirst and FigureStandfirst — a union
rather than two optional fields, so "both" is not a thing a brief can express.`,
  question: (file) =>
    (
      `If the page in file "${file.path}" renders a standfirst (Standfirst, ` +
        `SentenceStandfirst or FigureStandfirst), does it lead with both a sentence ` +
        `head and a hero figure? Answer true only if both loud elements appear on ` +
        `the same page — a hero figure whose old sentence sits quietly on the fact ` +
        `rule is the compliant shape, and pages with no standfirst at all answer ` +
        `false.`
    ),
  canonicalPath: (stem) => `apps/web/src/routes/_authed/$workspaceId/${stem}.tsx`,
  floors: { error: 0.75, warn: 0.6 },
};

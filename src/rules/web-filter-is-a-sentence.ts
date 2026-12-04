import type { LintRule } from "../types.js";

export const webFilterIsASentence: LintRule = {
  slug: "web-filter-is-a-sentence",
  title: "A narrowable list is filtered by pill chips, not a sentence",
  docRef: "design-system.md §8.15, ADR 0067",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/components/") && path.endsWith(".tsx"),
  context: `A filter is a sentence whose clauses are its controls: under the search, one
sentence says what the list is and what it is not narrowed by; its clauses are
the controls, set ones carry a ×, and each clause opens the picker for its own
question — never one picker for every facet. The ledger
(components/transactions/ledger-filter.tsx) is the reference build; copy its
shape rather than reaching for a row of pill chips. Never: a closed disclosure
hiding what is applied; unlabelled rows of chips; a count of filters in place of
their names.`,
  question: (file) =>
    (
      `Does file "${file.path}" offer a list's filter as a wrapping row or bar ` +
        `of pill/chip toggles (variant="pill" buttons with aria-pressed, one per ` +
        `facet value), a closed disclosure hiding what is applied, or a filter ` +
        `count in place of the facet names — instead of the one-sentence filter ` +
        `whose clauses are its controls? Answer true only if the component ` +
        `narrows a list the reader is reading. A standalone toggle that is a ` +
        `setting (not a list filter), tabs that switch views rather than narrow ` +
        `one list, and pickers/drawers themselves answer false.`
    ),
  canonicalPath: (stem) => `apps/web/src/components/labels/${stem}.tsx`,
  floors: { error: 0.7, warn: 0.5 },
};

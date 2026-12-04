import type { LintRule } from "../types.js";

// An action's index.ts is exactly `src/<domain>/<action>/index.ts`; the
// domain-level `repository/`, `readers/`, `operations/` and `lib/` barrels
// share the shape but are not use cases.
const ACTION_INDEX =
  /^packages\/use-cases\/src\/(?!lib\/)[^/]+\/(?!repository\/|readers\/|operations\/|lib\/)[^/]+\/index\.ts$/;

export const useCaseLogicExtracted: LintRule = {
  slug: "use-case-logic-extracted",
  title: "Imperative logic belongs in readers/operations",
  docRef: "architecture-conventions.md §4a",
  appliesTo: (path) =>
    ACTION_INDEX.test(path) && !path.endsWith(".test.ts"),
  context: `When a use-case index.ts grows beyond ~40 lines of imperative logic — null
checks, fallback values, JSONB parsing, data transforms, conditional writes — that logic
is extracted into readers/ (read-side) and operations/ (write-side). index.ts stays
declarative: sequencing, Promise.all groupings, transaction boundaries, provider-error
boundaries, audit/analytics/mail emission, response composition. Under ~40 lines, or a
single repository call plus a null check, the base triad alone is fine — extraction is
not required.`,
  question: (file) =>
    (
      `Does the use-case index.ts "${file.path}" hold substantially more than ~40 lines ` +
        `of imperative logic that belongs in readers/ or operations/ — building maps ` +
        `over query results, next-state validation gates, JSONB parsing with fallbacks, ` +
        `data transforms, conditional writes, composing a notification message? These ` +
        `belong in index.ts and are NOT violations: sequencing and Promise.all ` +
        `groupings, transaction boundaries, dispatching to already-extracted ` +
        `readers/operations, wrapping a provider error into a domain error, emitting ` +
        `audit/analytics/mail events (e.g. void sendEmail.execute), dispatching ` +
        `webhook cases to extracted operations, and composing the return value. A ` +
        `doc comment citing the ADR or naming the sanctioned shape is evidence the ` +
        `pattern is deliberate. Answer false when the imperative work already lives ` +
        `in readers/ or operations/ and index.ts only sequences it, or for a short ` +
        `simple action.`
    ),
  canonicalPath: (stem) => `packages/use-cases/src/labels/${stem}/index.ts`,
  floors: { error: 0.6, warn: 0.5 },
};

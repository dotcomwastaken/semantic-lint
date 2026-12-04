import type { LintRule } from "../types.js";

// An action's index.ts is exactly `src/<domain>/<action>/index.ts`; the
// domain-level `repository/`, `readers/`, `operations/` and `lib/` barrels
// share the shape but are not namespaces.
const ACTION_INDEX =
  /^packages\/use-cases\/src\/(?!lib\/)[^/]+\/(?!repository\/|readers\/|operations\/|lib\/)[^/]+\/index\.ts$/;

export const useCaseShape: LintRule = {
  slug: "use-case-shape",
  title: "Use-case namespace is more than { execute, schemas }",
  docRef: "architecture-conventions.md §4",
  appliesTo: (path) =>
    ACTION_INDEX.test(path) && !path.endsWith(".test.ts"),
  context: `The namespace a use case's index.ts exports is exactly { execute, schemas }
— nothing else. No get/patch/consume siblings: a second entry point is a second folder,
and shared code goes to a domain-level readers/, operations/, repository/ or lib/.
Sanctioned exceptions: an action with no HTTP entry point omits schemas — its namespace
is { execute } alone (Inngest-only or internal actions, e.g. auth/provision-user,
plaid/sync-transactions, mail/send-email); webhook handlers keep { execute, schemas }
but the route skips zValidator and the use case safeParses the raw body itself.`,
  question: (file) =>
    (
      `Does the use-case namespace exported by "${file.path}" have a shape other than ` +
        `{ execute, schemas } — or { execute } alone for an action with no HTTP entry ` +
        `point? Answer true only if it exports extra methods, sibling entry points, or ` +
        `anything beyond the sanctioned shapes.`
    ),
  canonicalPath: (stem) => `packages/use-cases/src/labels/${stem}/index.ts`,
  floors: { error: 0.85, warn: 0.7 },
};

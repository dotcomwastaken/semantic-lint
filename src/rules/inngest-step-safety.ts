import type { LintRule } from "../types.js";

export const inngestStepSafety: LintRule = {
  slug: "inngest-step-safety",
  title: "Inngest step leaks secrets, loses counters, or mixes call with writes",
  docRef: "architecture-conventions.md §10",
  // The functions live under apps/api (the spec's `packages/inngest/src/functions/`
  // matches nothing in this repo); packages/inngest holds only client and events.
  appliesTo: (path) =>
    path.startsWith("apps/api/src/inngest/functions/") &&
    !path.endsWith(".test.ts"),
  context: `Step output is serialized and stored by Inngest: never return a row that
carries a secret from step.run — load a summary instead and let the use case fetch the
decrypted value itself. A counter incremented inside a memoized step is lost on replay:
return 1 | 0 from each step and sum the results. An AI/model call is split from the
writes that follow it, because a retry re-runs the whole step.`,
  question: (file) =>
    (
      `Does the Inngest function in file "${file.path}" return a secret from a step.run, ` +
        `increment a counter inside a memoized step, or run a model call and its writes ` +
        `inside one step? Answer true only if one of these step-safety rules is broken. ` +
        `Metrics emitted inside a step.run are the sanctioned placement — memoization ` +
        `is what keeps a retried run from double-emitting — and are not a violation. ` +
        `A comment citing the memoization rationale or the secret rule is evidence ` +
        `the placement is deliberate.`
    ),
  canonicalPath: (stem) => `apps/api/src/inngest/functions/${stem}.ts`,
  floors: { error: 0.9, warn: 0.55 },
};

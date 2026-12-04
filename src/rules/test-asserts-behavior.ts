import type { LintRule } from "../types.js";

export const testAssertsBehavior: LintRule = {
  slug: "test-asserts-behavior",
  title: "Test would pass against a no-op implementation",
  docRef: "AGENTS.md \"Testing\", architecture-conventions.md §11",
  appliesTo: (path) => path.endsWith(".test.ts"),
  gathers: (path) => {
    const useCase = /^apps\/api\/src\/test\/use-cases\/(.+)\/index\.test\.ts$/.exec(path);
    if (useCase) return [`packages/use-cases/src/${useCase[1]}/index.ts`];
    if (path.includes("/__tests__/"))
      return [path.replace("/__tests__/", "/").replace(/\.test\.ts$/, ".ts")];
    return [path.replace(/\.test\.ts$/, ".ts")];
  },
  context: `Tests exist to fail when behavior breaks. A test that would pass unchanged
against a no-op or trivially wrong implementation — one that returns empty, zero or
null for every output and writes nothing — is not a test. Assertions like
expect(result).toBeDefined(), expect(result.isOk()).toBe(true) with nothing read out
of the value, or toHaveLength(n) on a list the test itself built, prove the code ran,
not that it was right.

Sanctioned thin tests (these are NOT violations):
- A route-level test through setupApiTest() + request is the accepted substitute for a
  domain whose only behavior is a single unconditional read or a third-party
  pass-through (call Stripe, translate the result) — it already exercises the full
  stack; asserting the status and the body's shape is enough there.
- A stub-mapping test, where a service is stubbed with canned values and the assertion
  checks what the unit did to them (a mapped severity, a computed cost, a filtered
  list, a translated error status) — the transformation is the behavior.
- An assertion on an emitted event or audit entry where the emission is the behavior
  (a fire-and-forget sendEvent / audit.emit path has no other observable outcome).`,
  question: (file) =>
    (
      `File "${file.path}" is a test file. state.related[0], when present, is the unit ` +
        `under test. Reading both: would this test file still pass if the unit were ` +
        `replaced with an implementation that returns empty/zero/null for every output ` +
        `and performs no writes? Read "empty" as well-typed but wrong — an ok() Result ` +
        `wrapping empty or zeroed fields, an empty list, an empty string, false — not a ` +
        `crash. Answer true only if the assertions are so weak, or so ` +
        `decoupled from the unit's actual outputs, that the broken implementation could ` +
        `not fail them. The sanctioned thin-test patterns in the context are NOT violations.`
    ),
  canonicalPath: (stem) => `packages/logger/src/${stem}.test.ts`,
  floors: { error: 0.75, warn: 0.45 },
};

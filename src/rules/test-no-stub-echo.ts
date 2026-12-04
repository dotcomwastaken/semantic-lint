import type { LintRule } from "../types.js";

export const testNoStubEcho: LintRule = {
  slug: "test-no-stub-echo",
  title: "Test asserts the stub's canned value back",
  docRef: "AGENTS.md \"Testing\", architecture-conventions.md §11",
  appliesTo: (path) => path.endsWith(".test.ts"),
  context: `A stub or mock is configured to return a canned value so the code under test
has something to work on. The test must then assert what the code DID with it. Asserting
the transformation of a canned value — a mapped severity, a computed cost, a filtered or
sorted list, a translated error status, a sum — is behavior. Asserting the canned value
itself, round-tripped un-transformed, is echo: it proves the stub works, not the code.

Echo (violation):
  const service = stub({ answers: { rule: { noul: 0.95 } } });
  const out = await lint(service, file);
  expect(out.answers.rule.noul).toBe(0.95);   // the stub's own number, handed back

Behavior (fine):
  const service = stub({ answers: { rule: { noul: 0.95 } } });
  const out = await lint(service, file);
  expect(out.diagnostics[0].severity).toBe("error");  // 0.95 mapped through the floors

A canned value that legitimately passes through as one field among transformed ones
(an id carried onto a result whose other fields were computed) is not echo. Echo is when
every expected value in a case is a value the test itself fed to the stub.`,
  question: (file) =>
    (
      `Does test file "${file.path}" contain test cases whose every assertion expects ` +
        `exactly the canned value a stub, mock or fake in that same test was configured ` +
        `to return, passed through un-transformed — so the case proves the stub works, ` +
        `not the code? Answer true only if such an echo case exists. Asserting a value ` +
        `the code computed, mapped, filtered, sorted or translated from the canned input ` +
        `answers false, as does a test with no stubs at all.`
    ),
  canonicalPath: (stem) => `src/${stem}.test.ts`,
  floors: { error: 0.75, warn: 0.5 },
};

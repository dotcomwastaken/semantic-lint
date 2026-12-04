import type { LintRule } from "../types.js";

export const testOutcomeOverWiring: LintRule = {
  slug: "test-outcome-over-wiring",
  title: "Test asserts only mock calls, never an outcome",
  docRef: "AGENTS.md \"Testing\", architecture-conventions.md §11",
  appliesTo: (path) => path.endsWith(".test.ts"),
  context: `A test proves an outcome: a return value, a Result's value or error status,
a row written or left untouched in the database, an HTTP response's status or body, an
emitted event's payload. A test whose only assertions are mock or spy call expectations
(toHaveBeenCalled, toHaveBeenCalledWith, toHaveBeenCalledTimes, mock.calls inspection)
pins the wiring — which collaborator was called with what — and passes as long as the
calls happen, whatever the unit then does with their answers.

A wiring assertion alongside outcome assertions is fine; the violation is wiring-only.
The one place a call expectation IS the outcome is a fire-and-forget path — sendEvent,
audit.emit, void sendEmail.execute(...) — where the emission has no other observable
result; asserting that call and its payload is an outcome assertion.`,
  question: (file) =>
    (
      `In test file "${file.path}", are the assertions exclusively mock/spy call ` +
        `expectations (toHaveBeenCalled, toHaveBeenCalledWith, toHaveBeenCalledTimes, ` +
        `mock.calls) with no assertion anywhere on an observable outcome — a return ` +
        `value, a Result, a database row, a response status or body? Answer true only if ` +
        `the file is wiring-only. Call expectations on a fire-and-forget emission ` +
        `(sendEvent, audit.emit, sendEmail) count as outcome assertions, and a file with ` +
        `any outcome assertion answers false.`
    ),
  canonicalPath: (stem) => `apps/api/src/test/use-cases/labels/${stem}/index.test.ts`,
  floors: { error: 0.85, warn: 0.5 },
};

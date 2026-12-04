import { join } from "node:path";

/**
 * Where the labelled fixtures live: `fixtures/` (rules) and `fixtures-drift/`
 * (doc watches) under one root. They are real code from the app the rules
 * were written for, so they ship separately; `SEMANTIC_LINT_FIXTURES` points
 * at a checkout of them. The default is `src/eval` beside these scripts —
 * the compiled scripts live in dist/eval, and must read the fixture sources.
 */
export function fixturesRoot(): string {
  return (
    process.env["SEMANTIC_LINT_FIXTURES"] ??
    join(import.meta.dirname, "..", "..", "src", "eval")
  );
}

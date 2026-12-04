import type { LintRule } from "../types.js";

export const repositoryNoLogic: LintRule = {
  slug: "repository-no-logic",
  title: "Repository contains business logic",
  docRef: "architecture-conventions.md §8",
  // `/repository` anchored to a segment boundary, so this package's own
  // `src/eval/fixtures/repository-*/` fixtures never match.
  appliesTo: (path) =>
    (path.includes("/repository/") || path.endsWith("/repository.ts")) &&
    !path.endsWith(".test.ts"),
  context: `A repository contains queries only. Every function receives { db, args } —
never the Services object — and returns raw query results. No business logic: no DTO
mapping, no dollars→cents conversion, no date formatting, no domain branching. A
repository never opens a transaction; one that joins a caller's transaction types its
db as DbOrTx and takes the handle it is given.`,
  question: (file) =>
    (
      `Does the repository in file "${file.path}" contain business logic — DTO mapping, ` +
        `unit or date conversion, derived thresholds or policy inside a write, a ` +
        `multi-statement ensure with race adoption, or opening a transaction — beyond ` +
        `plain Drizzle query construction? A write with a descriptive domain verb ` +
        `(closeEntryWindow, writeSubjects) that is still one query-shaped write is ` +
        `sanctioned when the file's doc comment ties it to its convention. Answer ` +
        `true only if logic that belongs in a use case, reader or operation is present.`
    ),
  canonicalPath: (stem) => `packages/use-cases/src/labels/${stem}/repository.ts`,
  floors: { error: 0.9, warn: 0.7 },
};

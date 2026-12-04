import type { LintRule } from "../types.js";

export const repositoryVerbShape: LintRule = {
  slug: "repository-verb-shape",
  title: "Repository verb contradicts its return shape",
  docRef: "architecture-conventions.md §8 + CQ-16-001",
  appliesTo: (path) =>
    (path.includes("/repository/") || path.endsWith("/repository.ts")) &&
    !path.endsWith(".test.ts"),
  context: `Repository verbs carry the return shape, so a call site knows what it gets
without opening the file: find* returns one row or null; get* returns a value that
always exists — an aggregate, a count, a map, a scalar; list* returns a collection for
display. CQ-16-001 ruled the documented table stands: a collection-returning read must
not be named get*. A descriptive domain verb is accepted only for a write that does
more than set columns named by the request.`,
  question: (file) =>
    (
      `Does any exported repository function in file "${file.path}" carry a verb that ` +
        `contradicts its return shape — a get* returning a collection, a list* returning ` +
        `a single row, a find* for a value that always exists? Answer true only if a ` +
        `name and its return shape disagree.`
    ),
  canonicalPath: (stem) => `packages/use-cases/src/labels/${stem}/repository.ts`,
  floors: { error: 0.75, warn: 0.5 },
};

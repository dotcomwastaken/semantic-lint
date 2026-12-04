import type { LintRule } from "../types.js";

export const errorStatusUnion: LintRule = {
  slug: "error-status-union",
  title: "Error status union lists a code nothing constructs",
  docRef: "architecture-conventions.md §6",
  appliesTo: (path) =>
    path.endsWith("/errors.ts") && !path.endsWith(".test.ts"),
  context: `A domain error class is <Domain>Error — never a …UseCaseError suffix — and
its HTTP status union lists only the codes the domain actually constructs, so widening
it is a deliberate edit rather than an accident. 401, 402 and 403 belong to no domain
error class: 401 is requireAuth's, 403 is requireWorkspace/requireWorkspaceOwner's,
402 is requireSubscription's. A row in another workspace reads as 404, never 403.`,
  question: (file) =>
    (
      `Does an error class in file "${file.path}" declare a status union member that no ` +
        `constructor call or branch in the file ever produces — or declare 401, 402 or ` +
        `403? Answer true only if the union is wider than what the code constructs.`
    ),
  canonicalPath: (stem) => `packages/use-cases/src/labels/${stem}/errors.ts`,
  floors: { error: 0.9, warn: 0.7 },
};

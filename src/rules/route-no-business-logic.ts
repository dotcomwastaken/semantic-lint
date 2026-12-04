import type { LintRule } from "../types.js";

export const routeNoBusinessLogic: LintRule = {
  slug: "route-no-business-logic",
  title: "Route handler contains business logic",
  docRef: "architecture-conventions.md §5 (Route Handlers)",
  appliesTo: (path) =>
    path.startsWith("apps/api/src/routes/") && !path.endsWith(".test.ts"),
  context: `Route handlers contain no business logic. A handler may only: parse/validate
input (zValidator), read c.var, call exactly one use case's execute(), and map the Result
to an HTTP response via handleResult or isErr(). Domain branching, data transformation,
and conditionals on domain state belong in the use case.`,
  question: (file) =>
    (
      `Does the route handler in file "${file.path}" contain business logic — domain ` +
        `branching, data transformation, or conditionals on domain state — beyond input ` +
        `validation, calling a use case, and mapping its Result to a response? ` +
        `Enumerating a validated body's fields into the use-case input — including a ` +
        `discriminated-union split on a literal field like entryType — is request-shape ` +
        `translation, not logic. A comment saying the fields are enumerated ` +
        `deliberately is evidence the wiring is intentional. Answer true only if ` +
        `logic that belongs in a use case is present.`
    ),
  canonicalPath: (stem) => `apps/api/src/routes/${stem}.ts`,
  floors: { error: 0.85, warn: 0.5 },
};

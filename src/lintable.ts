/**
 * The extension gate the rule predicates themselves don't carry: rules match
 * by path shape (`/repository/`, `apps/api/src/routes/`), so without this a
 * stray README.md or generated .d.ts in a matched directory would be read and
 * judged (declaration stubs got linted exactly that way, 2026-09-26).
 */
export function isLintableSource(path: string): boolean {
  return (
    (path.endsWith(".ts") || path.endsWith(".tsx")) && !path.endsWith(".d.ts")
  );
}

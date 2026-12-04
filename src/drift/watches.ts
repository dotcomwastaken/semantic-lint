import type { DocWatch } from "./types.js";

/**
 * The AGENTS.md sections watched for drift, with the code paths that can
 * stale each one. Prefix match is `path.startsWith(prefix)`; overlap is
 * intended — a use-cases diff fires three watches, each a different question
 * against a different excerpt. Headings are pinned against the live file;
 * a restructured section is a skip, never a failure (see run.ts).
 *
 * Only sections whose floors survive `npm run eval:drift` are registered —
 * the spec's drop provision. Dropped at the 2026-09-26 baseline: additive-only
 * doc history, no corrective pair to set a floor from (repository-pattern,
 * route-pattern, database, migrations, background-jobs, testing, marketing);
 * and ai-providers, whose only corrective history is a pure R100 file move —
 * the question's internal-refactor carve-out rightly refuses it, so no floor
 * in the sweep separates (violating 0.49, compliant 0.17).
 */
export const watches: readonly DocWatch[] = [
  {
    slug: "agents-use-case-pattern",
    doc: "AGENTS.md",
    heading: "## Use-Case Pattern",
    watches: ["packages/use-cases/src/"],
    title: "Diff may stale AGENTS.md §Use-Case Pattern",
    floors: { error: 0.5, warn: 0.3 },
  },
  {
    slug: "agents-service-injection",
    doc: "AGENTS.md",
    heading: "## Service Injection",
    watches: ["packages/use-cases/src/", "apps/api/src/app.ts"],
    title: "Diff may stale AGENTS.md §Service Injection",
    floors: { error: 0.7, warn: 0.3 },
  },
  {
    slug: "agents-error-handling",
    doc: "AGENTS.md",
    heading: "## Error Handling",
    watches: ["packages/use-cases/src/", "apps/api/src/"],
    title: "Diff may stale AGENTS.md §Error Handling",
    floors: { error: 0.8, warn: 0.3 },
  },
  {
    // The web rules moved beside the code on 2026-12-02; the whole file is
    // the section (its one h1 runs to the end).
    slug: "agents-web-app",
    doc: "apps/web/AGENTS.md",
    heading: "# Finn web app — Rules for AI Agents",
    watches: ["apps/web/src/"],
    title: "Diff may stale apps/web/AGENTS.md",
    floors: { error: 0.6, warn: 0.3 },
  },
];

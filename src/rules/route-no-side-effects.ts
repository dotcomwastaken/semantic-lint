import type { LintRule } from "../types.js";

export const routeNoSideEffects: LintRule = {
  slug: "route-no-side-effects",
  title: "Route handler emits side effects",
  docRef: "architecture-conventions.md §5–6",
  appliesTo: (path) =>
    path.startsWith("apps/api/src/routes/") && !path.endsWith(".test.ts"),
  context: `Side effects — event emission (sendEvent), notifications (email), analytics —
live inside the use case, not the route handler. A handler validates input, calls a use
case and maps its Result to an HTTP response; it never itself sends an Inngest event,
queues a notification, or fires an analytics call.`,
  question: (file) =>
    (
      `Does the route handler in file "${file.path}" itself emit side effects — sending ` +
        `events, notifications or analytics — instead of leaving them to the use case it ` +
        `calls? Answer true only if the handler, not a use case, performs the emission.`
    ),
  canonicalPath: (stem) => `apps/api/src/routes/${stem}.ts`,
  floors: { error: 0.9, warn: 0.7 },
};

import type { LintRule } from "../types.js";

export const webEntryMirrorsPage: LintRule = {
  slug: "web-entry-mirrors-page",
  title: "An index entry phrases its own line instead of the page's",
  docRef: "AGENTS.md \"An index entry says what its page says\", design-system.md §5.3",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/components/") && path.endsWith("-entry.tsx"),
  gathers: (path) => [path.replace(/-entry\.tsx$/, "-brief.ts")],
  context: `An index entry says what the page it opens says, from the destination's own
*EntryLine builder, so the two cannot drift and the entry inherits the sync
gate. An entry that phrases its own line will eventually contradict its page —
that is how "Food and drink leads, $1,904.22" ended up beside "Food and drink
took two thirds of what you spent." An entry leads with its figure, not its
name; its hint is one sentence with a full stop, the same register as a
headline.`,
  question: (file) =>
    (
      `File "${file.path}" renders an index entry, and state.related[0] is the ` +
        `destination page's brief builder. Answer true only if the entry's figure ` +
        `or sentence contradicts, duplicates, or invents beyond what the page's own ` +
        `head/lede says — a different verdict, a figure the page never names, or a ` +
        `line phrased from data the brief does not carry. An entry that quotes or ` +
        `excerpts the brief's head/lede, or that quietly falls back behind the sync ` +
        `gate, answers false.`
    ),
  canonicalPath: (stem) => `apps/web/src/components/runway/${stem}-entry.tsx`,
  floors: { error: 0.9, warn: 0.7 },
};

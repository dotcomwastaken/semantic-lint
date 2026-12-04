import type { LintRule } from "../types.js";

export const webNoBlankTextBox: LintRule = {
  slug: "web-no-blank-text-box",
  title: "A blank text box asks the reader to author a question for Finn",
  docRef: "ADR 0039/0055, AGENTS.md premise 3",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/") && path.endsWith(".tsx"),
  context: `Finn asks the question on their behalf. They do not know what to ask, so
there is no blank text box anywhere (ADR 0039) — the index is the questions, and
the figures are the answers. Finn goes deeper, never sideways (ADR 0055): the
only user-initiated AI runs down the sentence already on screen; anything
needing a new query is a route, not a control.`,
  question: (file) =>
    (
      `Does file "${file.path}" render a free-text input whose empty state invites ` +
        `the reader to author a question, prompt or constraint for Finn to answer — ` +
        `an "Ask Finn anything" box, an assistant prompt textarea, a blank field ` +
        `whose label leaves its purpose to the reader? Answer true only for an ` +
        `open-ended prompt aimed at Finn. Search and filter fields, form inputs ` +
        `that record a fact about the reader's money (a label's name, a note on a ` +
        `charge, a merchant), login and workspace fields, and textareas with a ` +
        `concrete purpose stated by their label all answer false.`
    ),
  canonicalPath: (stem) => `apps/web/src/components/shell/${stem}.tsx`,
  floors: { error: 0.9, warn: 0.6 },
};

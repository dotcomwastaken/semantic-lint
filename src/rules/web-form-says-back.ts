import type { LintRule } from "../types.js";

export const webFormSaysBack: LintRule = {
  slug: "web-form-says-back",
  title: "A form is hand-rolled or breaks the sheet-that-asks anatomy",
  docRef: "design-system.md §8.14, ADR 0066",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/components/") && path.endsWith(".tsx"),
  context: `A form asks, and says back what it made: every form is FormDrawer/Form from
the app's form-drawer package — do not hand-roll a form shell. A dateline and a question
for a head (never the form's type, "New label"); line fields; NameRun for a
two-to-six choice; the amount at figure size; one say sentence from a pure
*-copy.ts; one ink pill that names what it makes. No Cancel in a drawer, no
byline, no accent ground — that is Finn's alone. A second road is an outlined
pill, a destructive action an underlined word at the far end.
The accent ground is the tell of a different family, not a violation: a sheet
on DrawerContent tone="accent" with a FinnByline, speaking in Finn's first
person ("Say it in your own words, and I'll keep them…"), is a Finn-speaking
surface (the elaborate, heads-up and note sheets) — the page's anatomy on
Finn's ground, outside this standard even where it holds a textarea and a
commit pill.`,
  question: (file) =>
    (
      `Does the form in file "${file.path}" break the sheet-that-asks standard? ` +
        `Answer true when the component builds a form and any of these hold: it ` +
        `hand-rolls a form shell (DrawerContent/DrawerHeader with boxed labelled ` +
        `inputs and its own Save/Cancel button row) instead of building on ` +
        `FormDrawer/Form from the app's form-drawer package; it drives FormDrawer with ` +
        `the old API — a title naming the form's type ("New rule", "New label"), ` +
        `a description or hint prop, a submitLabel, a Cancel inside the drawer — ` +
        `instead of a dateline and a question for a head, line fields, and one ` +
        `ink pill that names what it makes; it carries a byline or avatar on the ` +
        `card ground. A form's subject never narrows the rule: a form about a ` +
        `label, a rule, a tally or a plan line is as much a form as one about ` +
        `money. First decide the ground and the voice, not the subject: a sheet ` +
        `on DrawerContent tone="accent" with a FinnByline, speaking as Finn in ` +
        `the first person (the elaborate/heads-up/note family), is Finn talking ` +
        `and never a form — answer false for it whatever it holds, textarea and ` +
        `commit pill included. Non-form components, pickers, and inline forms ` +
        `keeping an underlined-word Cancel via onCancel answer false.`
    ),
  canonicalPath: (stem) => `apps/web/src/components/labels/${stem}.tsx`,
  floors: { error: 0.9, warn: 0.6 },
};

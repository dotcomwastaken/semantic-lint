import type { LintRule } from "../types.js";

export const webRowIsARecord: LintRule = {
  slug: "web-row-is-a-record",
  title: "A list row carries verbs or actions instead of opening its sheet",
  docRef: "design-system.md §8.2, ADR 0092/0094",
  appliesTo: (path) =>
    path.startsWith("apps/web/src/components/") && path.endsWith(".tsx"),
  context: `Every row is a record, not only the ledger's. A row says what the thing is;
the tap opens its sheet, which holds edit, pause, share, copy, end and delete.
There is no icon strip on hover (RowActions is deleted), no switch, chip or link
on the row; delete is the sheet's destructiveAction word. Never put a verb back
on the row; a new verb is a line on the sheet. Exceptions: a reorder grip
(Rules), rows that are a form's fields or a picker's choices (the draft), To
sort (a chore page whose rows exist to be acted on), settings/connection
furniture rows (a bank row's reconnect/disconnect controls), and headers that
stand in for rows excluded from the data. A doc comment citing the sanctioning
ADR is evidence a shape is deliberate.`,
  question: (file) =>
    (
      `Does a list row rendered by file "${file.path}" carry a verb or action on ` +
        `the row itself — a button, switch, chip, link or hover icon strip that acts ` +
        `on the row's thing — instead of the whole row opening a sheet? Answer true ` +
        `only for rows that are records of a thing (a transaction, a label, a plan ` +
        `line, a rule). Answer false for the sanctioned shapes: rows that are a ` +
        `form's fields (checkboxes, inline inputs on a draft the reader keeps or ` +
        `unticks), a picker's choices, a reorder grip, To sort's row verbs, a ` +
        `settings or connection row whose controls (reconnect, disconnect, retry) ` +
        `are the furniture's own apparatus, and a header that stands in for a row ` +
        `excluded from the data. A doc comment citing the ADR that sanctions the ` +
        `shape is evidence it is deliberate.`
    ),
  canonicalPath: (stem) => `apps/web/src/components/labels/${stem}.tsx`,
  floors: { error: 0.9, warn: 0.7 },
};

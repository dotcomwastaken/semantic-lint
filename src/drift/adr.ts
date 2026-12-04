import { extractSection } from "./sections.js";

/** The word after `**Status:**` — "Accepted", "Superseded", "Deprecated", … */
export function adrStatus(markdown: string): string | undefined {
  return markdown.match(/^- \*\*Status:\*\*\s*([A-Za-z]+)/m)?.[1];
}

/** Numbers named on a header relation line, e.g. "Amended by" → ["0057"]. */
export function adrRelations(markdown: string, relation: string): string[] {
  const line = markdown.split("\n").find((l) => l.startsWith(`- **${relation}:**`));
  return line ? [...line.matchAll(/\[(\d{4})/g)].map((m) => m[1]!) : [];
}

/** The record's title line, its Decision, and every in-file Amendment section. */
function decisionOf(markdown: string): string | undefined {
  const decision = extractSection(markdown, "## Decision");
  if (decision === undefined) return undefined;
  const title = markdown.split("\n").find((l) => l.startsWith("# ")) ?? "";
  const amendments = markdown
    .split("\n")
    .filter((l) => /^## Amendment/.test(l.trim()))
    .map((heading) => extractSection(markdown, heading.trim()))
    .filter((section): section is string => section !== undefined);
  return [title, decision, ...amendments].join("\n\n");
}

/**
 * What Jev reads of a decision record: its own Decision and amendments, then
 * each amending record's the same way. `undefined` when the record has no
 * Decision section — a restructure is a skip, never a failure.
 */
export function adrExcerpt(markdown: string, amenders: readonly string[] = []): string | undefined {
  const own = decisionOf(markdown);
  if (own === undefined) return undefined;
  const extra = amenders
    .map(decisionOf)
    .filter((d): d is string => d !== undefined)
    .map((d) => `Amended by:\n\n${d}`);
  return [own, ...extra].join("\n\n---\n\n");
}

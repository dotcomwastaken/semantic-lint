export interface DocWatch {
  /** Diagnostic id, kebab-case, unique. Also the question key sent to Jev. */
  slug: string;
  /** Repo-relative doc path, e.g. "AGENTS.md". */
  doc: string;
  /** Full heading line, e.g. "## Route Pattern". The section ends at the next
      heading of the same or higher level. */
  heading: string;
  /** Changed-file path prefixes that can stale this section. */
  watches: readonly string[];
  /** One-line description shown in output. */
  title: string;
  floors: { error: number; warn: number };
  /**
   * "adr": `doc` is a decision record, asked whether the diff contradicts it
   * rather than whether it stales it; its excerpt is the Decision plus any
   * Amendment sections, and it is skipped unless its status is Accepted.
   * Absent means an AGENTS.md-style section.
   */
  kind?: "section" | "adr" | undefined;
  /** ADRs whose Decision amends this one: read into the excerpt, and a diff editing them suppresses it too. */
  alsoRead?: readonly string[] | undefined;
}

export interface ChangedFile {
  path: string; // repo-relative
  diff: string; // unified diff for this file only, capped
}

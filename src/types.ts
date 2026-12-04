import type { Rule } from "@dcwt/drift";

export type {
  Diagnostic,
  FileSkip,
  Floors,
  LintFile,
  LintSummary,
} from "@dcwt/drift";

/**
 * Finn's rules are drift rules with the optional fields made mandatory: every
 * rule here cites the doc it enforces, carries the convention excerpt, and has
 * fixtures (so a canonical eval path is not optional).
 */
export interface LintRule extends Rule {
  /** Where the prose rule lives, e.g. "architecture-conventions.md §5" or "CQ-16-001". */
  docRef: string;
  /** Verbatim excerpt of the documented convention the model judges against. */
  context: string;
  canonicalPath: (stem: string) => string;
}

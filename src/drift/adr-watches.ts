import type { DocWatch } from "./types.js";

/**
 * Decision records docs-drift asks each diff to keep, with the code paths
 * each one governs. Central rather than tagged in each ADR: floors live here
 * anyway, and only calibrated records are registered (the drop provision), so
 * a tag on a hundred files would promise coverage that does not exist.
 * adr-watches.test.ts fails when a registered record is no longer in force or
 * a live amender is missing from `alsoRead`.
 *
 * v1 is the engineering records nothing else enforces: eslint, the lint
 * rules, depcruise and the OpenAPI check already hold the rest, and the
 * product and design records are the web-* rules' and the Web app watch's.
 * Warn-only (error 1) until a replay of history proves each one.
 *
 * Dropped at the 2026-09-30 baseline: 0021 (tenancy). Its Decision is too
 * general to judge a refactor by — the forward fix 7605e26e read 0.68, above
 * both reversed fixes (0.49, 0.60) — and a changed workspace filter is
 * already the review gate's tenancy dimension.
 */
const adr = (
  slug: string,
  doc: string,
  watches: readonly string[],
  title: string,
  warn: number,
  alsoRead?: readonly string[],
): DocWatch => ({
  kind: "adr",
  slug,
  doc: `docs/Decisions/${doc}`,
  heading: "## Decision",
  watches,
  title,
  floors: { error: 1, warn },
  ...(alsoRead ? { alsoRead: alsoRead.map((d) => `docs/Decisions/${d}`) } : {}),
});

export const adrWatches: readonly DocWatch[] = [
  adr(
    "adr-0014-field-encryption",
    "0014-field-encryption-aes-gcm.md",
    ["packages/crypto/src/", "packages/db/src/"],
    "Diff may breach ADR 0014 (field encryption)",
    0.6,
  ),
  adr(
    "adr-0042-plaid-failure-classes",
    "0042-plaid-failure-classes.md",
    ["packages/plaid/src/", "packages/use-cases/src/plaid/", "apps/api/src/inngest/lib/unwrap.ts"],
    "Diff may breach ADR 0042 (Plaid failure classes)",
    0.45,
    ["0112-the-bank-is-a-provider-behind-a-seam-the-domain-owns.md"],
  ),
  adr(
    "adr-0054-mcp-surface",
    "0054-the-mcp-surface-is-read-only-and-account-wide.md",
    ["apps/api/src/mcp/"],
    "Diff may breach ADR 0054 (the MCP surface)",
    0.5,
    ["0057-the-mcp-write-path-starts-with-annotations.md"],
  ),
];

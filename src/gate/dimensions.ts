import type { ChangedFile } from "../drift/types.js";

/** A rule that escalates on its own, with no key and no model call. */
export interface GateTrigger {
  slug: string;
  title: string;
  test: (change: ChangedFile) => boolean;
}

/** One risk the model is asked about; `hint` picks the files to name as the focus. */
export interface GateDimension {
  slug: string;
  title: string;
  question: string;
  hint: RegExp;
  floor: number;
}

const under =
  (...prefixes: string[]) =>
  (change: ChangedFile) =>
    prefixes.some((prefix) => change.path.startsWith(prefix));

// Added lines only: a drop in a follow-up deploy is sanctioned (AGENTS.md
// §Migrations), but it is exactly the migration a second pair of eyes is for.
const NOT_ADDITIVE =
  /^\+(?!\+\+).*\b(DROP\s|RENAME\s|ALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b|SET\s+NOT\s+NULL)/im;

export const triggers: readonly GateTrigger[] = [
  {
    slug: "migration-not-additive",
    title: "Migration drops, renames or tightens",
    test: (change) =>
      change.path.startsWith("packages/db/drizzle/") &&
      change.path.endsWith(".sql") &&
      NOT_ADDITIVE.test(change.diff),
  },
  {
    slug: "migration",
    title: "Migration",
    test: (change) =>
      change.path.startsWith("packages/db/drizzle/") && change.path.endsWith(".sql"),
  },
  {
    slug: "auth-boundary",
    title: "Auth, workspace gate or crypto",
    test: under("apps/api/src/middleware/", "apps/api/src/mcp/auth.ts", "packages/crypto/src/"),
  },
  {
    slug: "webhook",
    title: "Plaid or Stripe webhook",
    test: under(
      "apps/api/src/routes/plaid-webhook.ts",
      "apps/api/src/routes/billing.ts",
      "packages/plaid/src/verify-webhook.ts",
      "packages/use-cases/src/plaid/handle-webhook/",
      "packages/use-cases/src/billing/handle-webhook/",
    ),
  },
  {
    slug: "data-purge",
    title: "Account deletion or retention",
    test: under(
      "packages/use-cases/src/auth/repository/delete-user-data.ts",
      "apps/api/src/inngest/functions/retention",
    ),
  },
  {
    slug: "deploy-config",
    title: "Boot config, CI or deploy",
    test: under("apps/api/src/config.ts", ".github/workflows/", "fly.toml"),
  },
];

const ask = (rest: string) => `Does any change in \`state.changes\` ${rest}`;

export const dimensions: readonly GateDimension[] = [
  {
    slug: "tenancy",
    title: "Tenancy",
    question: ask(
      "add, remove or loosen a filter or check that decides whose rows are read or " +
        "written — a workspaceId or ownerId condition, assertSameWorkspace, " +
        "requireWorkspace or requireWorkspaceOwner, or an account-wide read? Renames " +
        "or moves that keep the same filter are not.",
    ),
    hint: /repository|readers|operations|middleware|routes|assert-same-workspace|mcp/,
    floor: 0.7,
  },
  {
    slug: "money",
    title: "Money math",
    question: ask(
      "change how an amount of money is computed — cents arithmetic, totals, signs, " +
        "rounding, currency, or which transactions count toward a figure? Formatting " +
        "an already-computed amount, or the words around it, is not.",
    ),
    hint: /budget-engine|dashboard|budget-entries|transactions|runway|placement/,
    floor: 0.8,
  },
  {
    slug: "auth-secrets",
    title: "Auth and secrets",
    question: ask(
      "change authentication, authorization, token or session handling, encryption " +
        "or decryption, secret handling, or what an unauthenticated request can reach?",
    ),
    hint: /auth|crypto|mcp|clerk|middleware|config/,
    floor: 0.5,
  },
  {
    slug: "money-events",
    title: "Plaid and Stripe events",
    question: ask(
      "change how a Plaid or Stripe webhook is verified, parsed, deduplicated or " +
        "acted on, or how bank sync or subscription state is written?",
    ),
    hint: /plaid|billing|stripe|webhook|sync/,
    floor: 0.5,
  },
  {
    slug: "durable-jobs",
    title: "Inngest jobs",
    question: ask(
      "change an Inngest function's step boundaries, what a step returns, " +
        "retry or NonRetriableError classification, idempotency, event names or fan-out?",
    ),
    hint: /inngest/,
    floor: 0.5,
  },
  {
    slug: "data-lifecycle",
    title: "Data lifecycle",
    question: ask(
      "delete, purge, erase or overwrite stored user data, change retention, or change " +
        "the database schema in a way that is not purely additive?",
    ),
    hint: /drizzle|schema|retention|delete|purge|erase/,
    floor: 0.5,
  },
];

const GENERATED = /(^|\/)(package-lock\.json|routeTree\.gen\.ts)$|\/drizzle\/meta\//;

/** Code the gate reads: source, SQL and deploy config, never tests or generated files. */
export function gateIncludes(path: string): boolean {
  return (
    /\.(ts|tsx|sql|ya?ml|toml)$/.test(path) &&
    !/\.test\.tsx?$/.test(path) &&
    !GENERATED.test(path)
  );
}

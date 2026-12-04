#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createSystemOneJudge, formatJson, formatStylish } from "@dcwt/drift";
import { collectDiff, watchedBy } from "./drift/collect-diff.js";
import { runDrift } from "./drift/run.js";
import { adrWatches } from "./drift/adr-watches.js";
import { watches as sectionWatches } from "./drift/watches.js";

// AGENTS.md sections ask whether a diff stales them; decision records ask
// whether it breaches them. One runner, one call per doc.
const watches = [...sectionWatches, ...adrWatches];

function usage(): string {
  return `docs-drift
  --base <ref>          default "origin/main...HEAD"
  --format stylish|json default stylish`;
}

async function main(): Promise<number> {
  let args;
  try {
    args = parseArgs({
      options: {
        base: { type: "string", default: "origin/main...HEAD" },
        format: { type: "string", default: "stylish" },
      },
    });
  } catch (err) {
    process.stderr.write(`docs-drift: ${err instanceof Error ? err.message : String(err)}\n${usage()}\n`);
    return 2;
  }

  const format = args.values.format;
  if (format !== "stylish" && format !== "json") {
    process.stderr.write(`docs-drift: unknown format "${format}"\n${usage()}\n`);
    return 2;
  }

  const apiKey =
    process.env.AI_DEFAULT_API_KEY ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    process.stderr.write(
      "docs-drift: set AI_DEFAULT_API_KEY (direnv loads it from .envrc)\n",
    );
    return 2;
  }

  const cwd = process.cwd();
  const changes = await collectDiff({
    base: args.values.base ?? "origin/main...HEAD",
    cwd,
    include: watchedBy(watches),
  });

  if (changes.length === 0) {
    console.log("no watched files changed");
    return 0;
  }

  const judge = createSystemOneJudge({
    apiKey,
    model: process.env.AI_MODEL_SYSTEM_ONE,
  });
  const summary = await runDrift({
    judge,
    watches,
    changes,
    readDoc: async (path) => {
      try {
        return await readFile(join(cwd, path), "utf8");
      } catch {
        return undefined;
      }
    },
  });

  console.log(format === "json" ? formatJson(summary) : formatStylish(summary));
  return summary.diagnostics.some((d) => d.severity === "error") ? 1 : 0;
}

main().then(
  (code) => {
    process.exit(code);
  },
  (err) => {
    process.stderr.write(`docs-drift: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  },
);

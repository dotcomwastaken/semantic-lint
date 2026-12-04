#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { collectFiles, createSystemOneJudge, formatJson, formatStylish, gitDiffFiles, runLint } from "@dcwt/drift";
import { loadHarvest, standfirstUnits, touchedBy } from "./copy/units.js";
import type { CopyUnit } from "./copy/units.js";
import { isLintableSource } from "./lintable.js";
import { ruleBySlug, rules } from "./rules/index.js";
import type { LintRule } from "./types.js";

function usage(): string {
  return `semantic-lint [paths...]
  --changed                 lint files changed vs origin/main (DEFAULT when no paths given)
  --copy <dir>              grade the page openings in a copy harvest instead of files
                            (the web app's harvest:copy script writes apps/web/.copy-harvest);
                            with --changed, only openings the working tree could have changed vs origin/main
  --staged                  lint staged files
  --rule <slug>             restrict to a rule; repeatable
  --format stylish|json     default stylish
  --error-floor <n>         override all error floors
  --warn-floor <n>          override all warn floors
  --concurrency <n>         default 4`;
}

function parseFloor(raw: string | undefined, flag: string): number | undefined {
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${flag} must be a number between 0 and 1`);
  }
  return value;
}

async function main(): Promise<number> {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        changed: { type: "boolean" },
        copy: { type: "string" },
        staged: { type: "boolean" },
        rule: { type: "string", multiple: true },
        format: { type: "string", default: "stylish" },
        "error-floor": { type: "string" },
        "warn-floor": { type: "string" },
        concurrency: { type: "string" },
      },
    });
  } catch (err) {
    process.stderr.write(`semantic-lint: ${err instanceof Error ? err.message : String(err)}\n${usage()}\n`);
    return 2;
  }

  const format = args.values.format;
  if (format !== "stylish" && format !== "json") {
    process.stderr.write(`semantic-lint: unknown format "${format}"\n${usage()}\n`);
    return 2;
  }

  const slugs = args.values.rule ?? [];
  let selected: readonly LintRule[] = rules;
  if (slugs.length > 0) {
    const unknown = slugs.filter((slug) => !ruleBySlug(slug));
    if (unknown.length > 0) {
      process.stderr.write(
        `semantic-lint: unknown rule${unknown.length > 1 ? "s" : ""} ${unknown.join(", ")}\n` +
          `known rules:\n${rules.map((rule) => `  ${rule.slug}`).join("\n")}\n`,
      );
      return 2;
    }
    selected = slugs.map((slug) => ruleBySlug(slug)!);
  }

  const errorFloor = parseFloor(args.values["error-floor"], "--error-floor");
  const warnFloor = parseFloor(args.values["warn-floor"], "--warn-floor");
  if (errorFloor !== undefined || warnFloor !== undefined) {
    selected = selected.map((rule) => ({
      ...rule,
      floors: {
        error: errorFloor ?? rule.floors.error,
        warn: warnFloor ?? rule.floors.warn,
      },
    }));
  }

  const concurrency = args.values.concurrency
    ? Number(args.values.concurrency)
    : 4;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    process.stderr.write(`semantic-lint: --concurrency must be a positive integer\n`);
    return 2;
  }

  const apiKey =
    process.env.AI_DEFAULT_API_KEY ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    process.stderr.write(
      "semantic-lint: set AI_DEFAULT_API_KEY (direnv loads it from .envrc)\n",
    );
    return 2;
  }

  const cwd = process.cwd();
  let files: { path: string; content: string }[] = [];
  let units: CopyUnit[] = [];
  if (args.values.copy !== undefined) {
    try {
      units = standfirstUnits(await loadHarvest(args.values.copy));
    } catch {
      process.stderr.write(
        `semantic-lint: no harvest at ${args.values.copy} — run the web app's harvest:copy script first\n`,
      );
      return 2;
    }
    if (args.values.changed) {
      // The working tree against main, so a sentence is graded before it is committed.
      units = touchedBy(units, new Set(await gitDiffFiles(cwd, ["origin/main"])));
    }
    files = units;
  } else {
    const paths = await collectFiles({
      paths: args.positionals,
      changed: args.values.changed || args.positionals.length === 0,
      staged: args.values.staged ?? false,
      cwd,
      // The rules are the lintability predicate, behind the extension gate
      // their path-shaped matching doesn't carry: a file nothing applies to is
      // never read, and the engine would drop it unjudged anyway.
      filter: (path) =>
        isLintableSource(path) &&
        selected.some((rule) => rule.appliesTo(path)),
    });
    for (const path of paths) {
      files.push({ path, content: await readFile(join(cwd, path), "utf8") });
    }
  }

  if (files.length === 0) {
    console.log("no files to lint");
    return 0;
  }

  const judge = createSystemOneJudge({
    apiKey,
    model: process.env.AI_MODEL_SYSTEM_ONE,
  });
  const summary = await runLint({
    judge,
    rules: selected,
    files,
    concurrency,
    readRelated: async (p) => {
      try {
        return await readFile(join(cwd, p), "utf8");
      } catch {
        return undefined;
      }
    },
  });

  console.log(format === "json" ? formatJson(summary) : formatStylish(summary));
  if (format === "stylish" && units.length > 0) {
    // A unit's path is a hash; say what it reads and which test produced it.
    const byPath = new Map(units.map((unit) => [unit.path, unit]));
    for (const path of new Set(summary.diagnostics.map((d) => d.path))) {
      const unit = byPath.get(path);
      if (!unit) continue;
      console.log(`\n${path}\n  from: ${unit.test}\n${unit.content.replace(/^/gm, "  | ")}`);
    }
  }
  return summary.diagnostics.some((d) => d.severity === "error") ? 1 : 0;
}

main().then(
  (code) => {
    process.exit(code);
  },
  (err) => {
    process.stderr.write(`semantic-lint: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  },
);

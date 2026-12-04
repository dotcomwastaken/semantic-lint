#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createSystemOneJudge } from "@dcwt/drift";
import { collectDiff, repoRoot } from "./drift/collect-diff.js";
import { gateIncludes } from "./gate/dimensions.js";
import { formatGate, runGate } from "./gate/run.js";

function usage(): string {
  return `review-gate — does this diff warrant a deep review? Advisory: always exits 0.
  --base <ref>          default "origin/main" (the working tree against main)
  --format stylish|json default stylish`;
}

async function main(): Promise<number> {
  let args;
  try {
    args = parseArgs({
      options: {
        base: { type: "string", default: "origin/main" },
        format: { type: "string", default: "stylish" },
      },
    });
  } catch (err) {
    process.stderr.write(`review-gate: ${err instanceof Error ? err.message : String(err)}\n${usage()}\n`);
    return 2;
  }
  const format = args.values.format;
  if (format !== "stylish" && format !== "json") {
    process.stderr.write(`review-gate: unknown format "${format}"\n${usage()}\n`);
    return 2;
  }

  const changes = await collectDiff({
    base: args.values.base ?? "origin/main",
    cwd: await repoRoot(process.cwd()),
    include: gateIncludes,
  });
  if (changes.length === 0) {
    console.log("review-gate: no code changed");
    return 0;
  }

  const apiKey = process.env.AI_DEFAULT_API_KEY ?? process.env.OPENROUTER_API_KEY;
  const judge = apiKey
    ? createSystemOneJudge({ apiKey, model: process.env.AI_MODEL_SYSTEM_ONE })
    : undefined;
  const gate = await runGate({ judge, changes });

  console.log(format === "json" ? JSON.stringify(gate, null, 2) : formatGate(gate));
  return 0;
}

main().then(
  (code) => {
    process.exit(code);
  },
  (err) => {
    // Advisory: a broken gate never blocks a push.
    process.stderr.write(`review-gate: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(0);
  },
);

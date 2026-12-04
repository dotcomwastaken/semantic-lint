import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { LintFile } from "../types.js";

/** One call a test made to a brief or copy export (apps/web/src/test/harvest-copy.ts). */
export interface HarvestRecord {
  module: string;
  fn: string;
  test: string;
  output: unknown;
  touches: string[];
}

interface HarvestFile {
  testFile: string;
  records: HarvestRecord[];
}

/**
 * A rendered page opening, linted as a file. The path is the module plus a
 * `#standfirst/<fn>/<hash>` fragment: no file rule's `appliesTo` matches a `#`,
 * and every copy rule requires one.
 */
export interface CopyUnit extends LintFile {
  /** First test that produced this rendering — for the report, never the state. */
  test: string;
  /** Module, test files and touched modules across every duplicate: what re-grades it. */
  sources: string[];
}

interface StandfirstLike {
  headline?: string | undefined;
  figure?: { label: string; value: string; hint?: string | undefined } | undefined;
  lede: string;
  facts: { value: string; label?: string | undefined }[];
  move?: { label: string } | undefined;
}

function isStandfirst(value: unknown): value is StandfirstLike {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.lede === "string" &&
    Array.isArray(v.facts) &&
    (typeof v.headline === "string" || (typeof v.figure === "object" && v.figure !== null))
  );
}

/** What Jev reads: the opening as a reader meets it, top to bottom. */
export function renderStandfirst(s: StandfirstLike): string {
  const lines: string[] = [];
  if (s.headline !== undefined) {
    lines.push(`head: ${s.headline}`);
  } else if (s.figure) {
    lines.push(`figure: ${s.figure.value} (${s.figure.label})`);
    if (s.figure.hint) lines.push(`hint: ${s.figure.hint}`);
  }
  lines.push(`lede: ${s.lede}`);
  if (s.facts.length > 0) {
    lines.push(`facts: ${s.facts.map((f) => (f.label ? `${f.value} ${f.label}` : f.value)).join(" · ")}`);
  }
  if (s.move) lines.push(`move: ${s.move.label}`);
  return lines.join("\n");
}

/** Standfirst units from a harvest, deduplicated on what they render. */
export function standfirstUnits(files: readonly HarvestFile[]): CopyUnit[] {
  const byContent = new Map<string, CopyUnit>();
  for (const { testFile, records } of files) {
    for (const record of records) {
      if (!isStandfirst(record.output)) continue;
      const content = renderStandfirst(record.output);
      const sources = [record.module, testFile, ...record.touches];
      const seen = byContent.get(content);
      if (seen) {
        seen.sources = [...new Set([...seen.sources, ...sources])];
        continue;
      }
      const hash = createHash("sha256").update(content).digest("hex").slice(0, 8);
      byContent.set(content, {
        path: `${record.module}#standfirst/${record.fn}/${hash}`,
        content,
        test: record.test,
        sources: [...new Set(sources)],
      });
    }
  }
  return [...byContent.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export async function loadHarvest(dir: string): Promise<HarvestFile[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith(".json")).sort();
  return Promise.all(
    names.map(async (name) => JSON.parse(await readFile(join(dir, name), "utf8")) as HarvestFile),
  );
}

/** Units a diff could have changed: its module, its test, or anything it calls. */
export function touchedBy(units: readonly CopyUnit[], changed: ReadonlySet<string>): CopyUnit[] {
  return units.filter((unit) => unit.sources.some((source) => changed.has(source)));
}

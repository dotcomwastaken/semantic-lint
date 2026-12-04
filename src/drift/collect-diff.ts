import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ChangedFile, DocWatch } from "./types.js";

const execFileAsync = promisify(execFile);

const DIFF_CAP = 6_000;
const TRUNCATION_NOTE = "\n[diff truncated]";

/** `git diff` names paths from the repo root; its pathspecs resolve from cwd. */
export async function repoRoot(cwd: string): Promise<string> {
  const { stdout } = await execFileAsync("git", ["rev-parse", "--show-toplevel"], { cwd });
  return stdout.trim();
}

/**
 * What docs-drift reads: files under some watch's prefixes, plus the watched
 * docs themselves, which the runner needs for its suppression rule.
 */
export function watchedBy(watches: readonly DocWatch[]): (path: string) => boolean {
  const prefixes = [...new Set(watches.flatMap((watch) => watch.watches))];
  const docs = new Set(watches.flatMap((watch) => [watch.doc, ...(watch.alsoRead ?? [])]));
  return (path) => docs.has(path) || prefixes.some((prefix) => path.startsWith(prefix));
}

/**
 * Collects the diff against `base`, narrowed by `include`: only included files
 * get their per-file diff fetched. Returned in `--name-only` order — diff
 * order is reading order.
 */
export async function collectDiff(options: {
  base: string; // e.g. "origin/main...HEAD", "a..b", or "origin/main" for the working tree
  cwd: string;
  include: (path: string) => boolean;
}): Promise<ChangedFile[]> {
  const { base, cwd, include } = options;

  const { stdout } = await execFileAsync(
    "git",
    ["diff", "--name-only", "--diff-filter=d", base],
    { cwd },
  );
  const paths = stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.replaceAll("\\", "/"));

  const changes: ChangedFile[] = [];
  for (const path of paths) {
    if (!include(path)) continue;
    const { stdout: diff } = await execFileAsync("git", ["diff", base, "--", path], {
      cwd,
    });
    if (diff.length === 0) continue; // mode changes, renames with no content
    changes.push({
      path,
      diff: diff.length > DIFF_CAP ? diff.slice(0, DIFF_CAP) + TRUNCATION_NOTE : diff,
    });
  }
  return changes;
}

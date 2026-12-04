import { beforeEach, describe, expect, it, vi } from "vitest";

const execMock = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFile: execMock }));

beforeEach(() => {
  execMock.mockReset();
});

// Imported after the mock declaration takes effect (vi.mock is hoisted).
import { collectDiff, watchedBy } from "./collect-diff.js";
import { watches } from "./watches.js";

const include = watchedBy(watches);

/** Dispatches the mock on the git argv shape collectDiff issues. */
function mockGit(
  nameOnly: string,
  perFile: Record<string, string>,
): void {
  execMock.mockImplementation((...args: unknown[]) => {
    const argv = args[1] as string[];
    const callback = args[args.length - 1] as (
      err: Error | null,
      result: { stdout: string },
    ) => void;
    if (argv.includes("--name-only")) {
      callback(null, { stdout: nameOnly });
      return;
    }
    const path = argv[argv.indexOf("--") + 1] as string;
    callback(null, { stdout: perFile[path] ?? "" });
  });
}

describe("collectDiff", () => {
  it("fetches diffs only for watched paths and doc paths, in name-only order", async () => {
    mockGit(
      [
        "apps/web/src/routes/x.tsx", // watched (web app)
        "README.md", // not watched
        "packages/use-cases/src/labels/create-label/index.ts", // watched
        "AGENTS.md", // a watched doc, kept for the suppression rule
      ].join("\n"),
      {
        "apps/web/src/routes/x.tsx": "--- a\n+++ b\n+web",
        "packages/use-cases/src/labels/create-label/index.ts": "--- a\n+++ b\n+uc",
        "AGENTS.md": "--- a\n+++ b\n+doc",
      },
    );

    const changes = await collectDiff({ base: "origin/main...HEAD", cwd: "/repo", include });

    expect(changes.map((c) => c.path)).toEqual([
      "apps/web/src/routes/x.tsx",
      "packages/use-cases/src/labels/create-label/index.ts",
      "AGENTS.md",
    ]);
    // Unwatched files never get a per-file diff call.
    const fetched = execMock.mock.calls
      .map((call) => (call[1] as string[]).at(-1))
      .filter((p): p is string => p !== "--name-only" && p !== undefined);
    expect(fetched).not.toContain("README.md");
  });

  it("caps each file's diff at 6_000 chars with a truncation note", async () => {
    const big = "x".repeat(9_000);
    mockGit("apps/web/src/routes/x.tsx\n", { "apps/web/src/routes/x.tsx": big });

    const changes = await collectDiff({ base: "HEAD", cwd: "/repo", include });

    expect(changes[0]?.diff).toBe("x".repeat(6_000) + "\n[diff truncated]");
  });

  it("drops files whose diff is empty", async () => {
    mockGit("apps/web/src/routes/x.tsx\nAGENTS.md\n", {
      "apps/web/src/routes/x.tsx": "",
      "AGENTS.md": "+doc edit",
    });

    const changes = await collectDiff({ base: "HEAD", cwd: "/repo", include });

    expect(changes.map((c) => c.path)).toEqual(["AGENTS.md"]);
  });

  it("returns an empty list when nothing changed is watched", async () => {
    mockGit("README.md\ndocs/foo.md\n", {});

    const changes = await collectDiff({ base: "HEAD", cwd: "/repo", include });

    expect(changes).toEqual([]);
    expect(execMock).toHaveBeenCalledOnce(); // the name-only call only
  });
});

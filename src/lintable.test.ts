import { describe, expect, it } from "vitest";
import { isLintableSource } from "./lintable.js";

describe("isLintableSource", () => {
  it("keeps .ts and .tsx", () => {
    expect(isLintableSource("packages/use-cases/src/auth/repository/index.ts")).toBe(true);
    expect(isLintableSource("apps/web/src/components/overview/overview.tsx")).toBe(true);
  });

  it("excludes .d.ts and non-source files a path-shaped rule would match", () => {
    expect(isLintableSource("packages/use-cases/src/auth/repository/types.d.ts")).toBe(false);
    expect(isLintableSource("packages/use-cases/src/auth/repository/README.md")).toBe(false);
    expect(isLintableSource("apps/api/src/routes/notes.txt")).toBe(false);
  });
});

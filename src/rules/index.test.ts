import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rules } from "./index.js";

describe("the rule registry", () => {
  it("registers 20 rules with unique slugs", () => {
    expect(rules).toHaveLength(20);
    const slugs = rules.map((rule) => rule.slug);
    expect(new Set(slugs).size).toBe(20);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("copy rules read only harvested units, and file rules never do", () => {
    const unit = "apps/web/src/components/overview/overview-brief.ts#standfirst/overviewBrief/0c4b9141";
    for (const rule of rules) {
      const copy = rule.slug.startsWith("copy-");
      expect(rule.appliesTo(unit), rule.slug).toBe(copy);
      if (copy) {
        expect(rule.appliesTo("apps/web/src/components/overview/overview-brief.ts"), rule.slug).toBe(false);
        expect(
          rule.appliesTo("apps/web/src/components/onboarding/first-look-brief.ts#standfirst/firstLookBrief/0a1b2c3d"),
          `${rule.slug}: the first look has no norm to judge against (ADR 0104)`,
        ).toBe(false);
      }
    }
  });

  it("every rule's canonical fixture path satisfies its own appliesTo", () => {
    // The judge sees the layer a fixture pretends to live in; a canonical
    // path appliesTo rejects would skip every fixture and gut the eval.
    for (const rule of rules) {
      const canonical = rule.canonicalPath("example");
      expect(rule.appliesTo(canonical), `${rule.slug}: ${canonical}`).toBe(true);
    }
  });

  it("every rule has error floor > warn floor", () => {
    for (const rule of rules) {
      expect(rule.floors.error).toBeGreaterThan(rule.floors.warn);
      expect(rule.floors.warn).toBeGreaterThan(0);
      expect(rule.floors.error).toBeLessThanOrEqual(1);
    }
  });

  it("no rule's appliesTo matches anything under src/eval/fixtures/", () => {
    // This file lives in src/rules; the fixtures are beside it in src/eval.
    const repoRoot = join(import.meta.dirname, "..", "..");
    const fixtureRoot = join(import.meta.dirname, "..", "eval", "fixtures");
    let fixturePaths: string[] = [];
    if (existsSync(fixtureRoot)) {
      const walk = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else fixturePaths.push(full);
        }
      };
      walk(fixtureRoot);
      fixturePaths = fixturePaths.map((full) =>
        full.slice(repoRoot.length + 1).replace(/\\/g, "/"),
      );
    }
    // Synthetic per-slug paths cover the invariant even before fixtures exist.
    for (const rule of rules) {
      fixturePaths.push(
        `src/eval/fixtures/${rule.slug}/violating/example.ts`,
        `src/eval/fixtures/${rule.slug}/compliant/example.ts`,
      );
    }

    for (const path of fixturePaths) {
      for (const rule of rules) {
        expect(
          rule.appliesTo(path),
          `${rule.slug} must not match fixture ${path}`,
        ).toBe(false);
      }
    }
  });

  it("the use-case rules never match a domain-level or lib barrel", () => {
    // Regression: the ACTION_INDEX lookahead once anchored with `$`, which
    // can never fire while `repository/` is followed by `/index.ts`, so every
    // domain-level barrel was asked the use-case questions (caught live on
    // auth/repository/index.ts, 2026-09-26).
    const barrels = [
      "packages/use-cases/src/auth/repository/index.ts",
      "packages/use-cases/src/budget-entries/readers/index.ts",
      "packages/use-cases/src/budget-entries/operations/index.ts",
      "packages/use-cases/src/ai/lib/index.ts",
      "packages/use-cases/src/lib/result/index.ts",
      "packages/use-cases/src/billing/handle-webhook/repository/index.ts",
    ];
    const useCaseRules = rules.filter((rule) =>
      ["use-case-shape", "use-case-logic-extracted"].includes(rule.slug),
    );
    expect(useCaseRules).toHaveLength(2);
    for (const path of barrels) {
      for (const rule of useCaseRules) {
        expect(
          rule.appliesTo(path),
          `${rule.slug} must not match barrel ${path}`,
        ).toBe(false);
      }
    }
    // And a real action's index.ts still matches both.
    const action = "packages/use-cases/src/auth/provision-user/index.ts";
    for (const rule of useCaseRules) {
      expect(rule.appliesTo(action), `${rule.slug} must match ${action}`).toBe(
        true,
      );
    }
  });

  it("test-asserts-behavior gathers the unit under test for each test layout", () => {
    const rule = rules.find((r) => r.slug === "test-asserts-behavior");
    expect(rule?.gathers?.("apps/api/src/test/use-cases/jars/create-jar/index.test.ts")).toEqual([
      "packages/use-cases/src/jars/create-jar/index.ts",
    ]);
    expect(rule?.gathers?.("packages/utils/src/__tests__/format.test.ts")).toEqual([
      "packages/utils/src/format.ts",
    ]);
    expect(rule?.gathers?.("packages/logger/src/logger.test.ts")).toEqual([
      "packages/logger/src/logger.ts",
    ]);
  });
});

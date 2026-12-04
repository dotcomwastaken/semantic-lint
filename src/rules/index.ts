// Extension contract: adding a rule = (1) create `src/rules/<slug>.ts` following
// the template, `canonicalPath` included (the eval throws without it), (2) add
// the import + array entry here, (3) add fixtures under
// `src/eval/fixtures/<slug>/`, (4) run `npm run eval` and set floors from the
// sweep. Nothing else in the package changes — the engine lives in `drift`.
import type { LintRule } from "../types.js";
import { routeNoBusinessLogic } from "./route-no-business-logic.js";
import { routeNoSideEffects } from "./route-no-side-effects.js";
import { repositoryNoLogic } from "./repository-no-logic.js";
import { repositoryVerbShape } from "./repository-verb-shape.js";
import { useCaseShape } from "./use-case-shape.js";
import { useCaseLogicExtracted } from "./use-case-logic-extracted.js";
import { errorStatusUnion } from "./error-status-union.js";
import { inngestStepSafety } from "./inngest-step-safety.js";
import { webFigureNeedsVerdict } from "./web-figure-needs-verdict.js";
import { webPageSingleHead } from "./web-page-single-head.js";
import { webDatelineEveryBranch } from "./web-dateline-every-branch.js";
import { webRowIsARecord } from "./web-row-is-a-record.js";
import { webFilterIsASentence } from "./web-filter-is-a-sentence.js";
import { webFormSaysBack } from "./web-form-says-back.js";
import { webNoBlankTextBox } from "./web-no-blank-text-box.js";
import { webEntryMirrorsPage } from "./web-entry-mirrors-page.js";
import { testAssertsBehavior } from "./test-asserts-behavior.js";
import { testNoStubEcho } from "./test-no-stub-echo.js";
import { testOutcomeOverWiring } from "./test-outcome-over-wiring.js";
import { copySaysWhatItMeans } from "./copy-says-what-it-means.js";

export const rules: readonly LintRule[] = [
  routeNoBusinessLogic,
  routeNoSideEffects,
  repositoryNoLogic,
  repositoryVerbShape,
  useCaseShape,
  useCaseLogicExtracted,
  errorStatusUnion,
  inngestStepSafety,
  webFigureNeedsVerdict,
  webPageSingleHead,
  webDatelineEveryBranch,
  webRowIsARecord,
  webFilterIsASentence,
  webFormSaysBack,
  webNoBlankTextBox,
  webEntryMirrorsPage,
  testAssertsBehavior,
  testNoStubEcho,
  testOutcomeOverWiring,
  copySaysWhatItMeans,
];

export function rulesForPath(path: string): LintRule[] {
  return rules.filter((rule) => rule.appliesTo(path));
}

export function ruleBySlug(slug: string): LintRule | undefined {
  return rules.find((rule) => rule.slug === slug);
}

# @dcwt/semantic-lint

A worked example of [drift](https://github.com/dotcomwastaken/drift): the
semantic rule pack that guards the codebase of Finn, a budgeting app. It's
published as a reference for what drift looks like on a real product, not as
a general-purpose linter. The rules name Finn's paths and quote its
conventions, so copy the pattern, not the rules.

It asks a System One model (calibrated yes/no probabilities, no prose)
questions about code and diffs, and compares each probability against a
floor set from evidence. It complements ESLint and an import-graph check and
never replaces either.

## The pattern every tool here shares

```
question  +  state (a file, or a diff)  →  judge  →  p (0..1)  →  compare to floor  →  finding / escalation
                                                                      ↑
                                      eval script: labelled fixtures from git history, sweep floors, pick one
```

1. **A question**: one yes/no question per rule, watch or risk. Everything the
   judge knows about the rule has to be in the question text.
2. **Fixtures**: real before/after examples, mined from git history or made by
   corrupting a good file into a bad one.
3. **Floors**: an eval script runs the fixtures and sweeps floors. Each floor
   is written down with a dated baseline in the eval file's header.
4. **Skips never fail a build**: a missing key or a provider outage exits 0.
   Only an error-severity finding fails.

## The three tools

| Tool | Reads | Asks | Exit |
|---|---|---|---|
| **`semantic-lint`** (`src/cli.ts`) | whole files | one question per applicable rule, one call per file | 1 on an error finding |
| **`docs-drift`** (`src/docs-drift.ts`) | a diff + one AGENTS.md section or ADR | "does this diff make the doc false without editing it?" or "does it contradict this decision?" | 1 on error; usually run as advisory |
| **`review-gate`** (`src/review-gate.ts`) | a diff | six risk questions + path rules | always 0 |
| **`semantic-lint --copy`** | page openings the web tests render | one question per `copy-*` rule | 1 on an error finding |

### semantic-lint: conventions in files

Twenty rules in `src/rules/`, one file each:

- **Architecture**: use-case shape, repositories, routes, error unions, Inngest step safety.
- **`web-*`**: the design system (one head per page, a row is a record, forms say back what they did).
- **`test-*`**: tests a no-op would pass.
- **`copy-*`**: rendered copy, below.

A rule declares which files it applies to (`appliesTo`), the excerpt of the
convention (`context`), the question, up to three related files it needs to
see (`gathers`), and `floors: { error, warn }`. An answer within ±0.1 of a
floor is asked again and the lower sample kept, so one borderline answer
can't flicker a build red.

### `--copy`: grading what the reader sees

The app's copy modules are pure functions the web tests already exercise. A
test-time harvest records what each call returns, and `semantic-lint --copy`
grades those rendered sentences rather than the source.
`copy-says-what-it-means` asks whether a page opening only restates numbers
and leaves the reader to judge them.

### docs-drift: does this diff make the docs wrong?

- **Watches** (`src/drift/watches.ts`) map an AGENTS.md heading to the code
  paths that can make it wrong. Only sections whose floors survived the eval
  are registered. Seven were dropped because git history held no correction
  to calibrate them against.
- **Decision records** (`src/drift/adr-watches.ts`): the same runner asks
  whether a diff *contradicts* an ADR still in force. A test fails if a
  registered ADR is superseded.
- A diff that already edits the doc is skipped: someone is already reviewing the prose.

### review-gate: does this diff need a deep review?

It routes; it doesn't judge. Path rules run first (migrations, auth and
crypto, webhooks, deletion, deploy config) and need no key. Then six risk
questions: tenancy, money, auth secrets, money events, durable jobs and data
lifecycle. Each asks whether the diff *touches* the risk. Big diffs are
batched riskiest-first, with a cost cap. Replayed over 150 commits, 25%
escalate, against a target of 15–30%.

## Evals

```sh
npm run build
SEMANTIC_LINT_FIXTURES=<dir> npm run eval        # rule floors
SEMANTIC_LINT_FIXTURES=<dir> npm run eval:drift  # doc-watch floors
npm run eval:gate -- --replay 150                # gate escalation rate (run inside the app's repo)
```

The fixtures are real code from the app, so they live in a private repository
and aren't part of this one. `SEMANTIC_LINT_FIXTURES` points at a checkout
holding `fixtures/` and `fixtures-drift/`.

## Setup

- **Key**: `AI_DEFAULT_API_KEY` (an OpenRouter key). `AI_MODEL_SYSTEM_ONE` optionally pins the model.
- **Cost**: a gate or drift call is ≤0.13¢; a whole-tree lint is a few cents. Every run prints its cost.

## Known limits

- **Scores shift between model versions.** Pin `AI_MODEL_SYSTEM_ONE` and re-run the evals when it changes.
- **Thin fixtures make floors optimistic.** When a real run flags something wrongly, it becomes a fixture.
- **The gate's durable-jobs question has no labelled positive yet**, so its 0.5 floor is untested.

## License

MIT

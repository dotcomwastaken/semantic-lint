import type { LintRule } from "../types.js";

export const webDatelineEveryBranch: LintRule = {
  slug: "web-dateline-every-branch",
  title: "A page branch renders without its own dateline",
  docRef: "AGENTS.md \"PageHeader takes no title\", ADR 0075",
  // The anatomy is a workspace-page concern: the _authed layout, OAuth
  // re-entry, login/register and settings are not standfirst pages.
  appliesTo: (path) =>
    path.startsWith("apps/web/src/routes/_authed/$workspaceId/") &&
    path.endsWith(".tsx"),
  context: `PageHeader takes no title on these pages: the dateline is the h1, and every
branch renders Dateline itself, including loading, empty and error. The
sanctioned shape is delegation: a loading or success branch rendered by an
imported page component (XPage, XPageSkeleton) or a Standfirst/
StandfirstSkeleton owns its dateline inside that component — the branch
satisfies this rule even though no Dateline JSX appears in the route file.
No SectionHeader under a dateline, no centred EmptyState for a page; ErrorState
size="page" is a sentence with a quiet retry. The dateline is the page's name
and its period, set in the apparatus face.`,
  question: (file) =>
    (
      `Does any branch of the page in file "${file.path}" — loading/skeleton, ` +
        `empty, error, or a data-missing case — lack the dateline? A branch ` +
        `delegated to an imported XPage/XPageSkeleton/Standfirst component ` +
        `counts as having it (those components own the dateline). Answer true ` +
        `only when a branch renders nothing where the dateline should be (a bare ` +
        `spinner, or a skeleton with no name/period of its own and no dateline ` +
        `beside it), or the route passes a title to PageHeader, or a branch opens ` +
        `on a SectionHeader or centred EmptyState in place of the dateline, or the ` +
        `route renders its own heading above the standfirst.`
    ),
  canonicalPath: (stem) => `apps/web/src/routes/_authed/$workspaceId/${stem}.tsx`,
  floors: { error: 0.9, warn: 0.85 },
};

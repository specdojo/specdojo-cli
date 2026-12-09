/**
 * Branch families that `repos[].preview_branch` may never name (PJR-J0WP). They are either
 * stable/release history the user publishes (`main`, `master`, `release/*`, tags), exec work
 * branches (`exec/*`), or branches guarded-push already pushes under their own name
 * (`develop`, `project/<id>/develop`, `feature/*`, `hotfix/*`). Keeping the preview branch outside
 * them lets guarded-push tell a preview push apart from an ordinary one before reading the config.
 */
const RESERVED_EXACT = new Set(["HEAD", "main", "master", "develop"]);
const RESERVED_PREFIXES = [
  "main/",
  "master/",
  "develop/",
  "release/",
  "exec/",
  "feature/",
  "hotfix/",
  "project/",
  "refs/",
  "tags/",
];

export function isReservedPreviewBranch(branch: string): boolean {
  return (
    RESERVED_EXACT.has(branch) || RESERVED_PREFIXES.some((prefix) => branch.startsWith(prefix))
  );
}

/** Characters guarded-push refuses as refspec or option syntax, checked before Git runs. */
export function hasRefspecSyntax(branch: string): boolean {
  return (
    /[\s:+*?\[\\~^]/u.test(branch) ||
    [...branch].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
  );
}

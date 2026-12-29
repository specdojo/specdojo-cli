// 調べるだけの項目（個票の `read_only: true`、PJR-65DF）の run の検査と、agent への案内。
// 変えてよいのは、この項目の個票・登録簿の記録と、この項目の run の記録だけとする。
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerEventFilePath } from "../../register/events.js";
import type { PjrItem, RegisterPaths } from "../../register/register.js";
import { ticketResponseMissing } from "../../register/ticket-response-check.js";
import { sharedTranslator } from "../../shared/messages/index.js";
import { OUTPUT_LOCALES } from "../../shared/output-locale.js";
import { registerItemCategory } from "../register.js";
import { taskRecordPrefixes } from "../run-records.js";
import { productIntegrationTarget } from "../task-repos.js";
import { isRebuiltOrRootOwnedPath, worktreeStatusPaths } from "../worktree-ops.js";
import { gitOutput, type ProductWorktree } from "../worktree.js";
import { repoRelativePath } from "./mode-shared.js";

/** Head of the block reason when a read-only item changed other files. */
export const READ_ONLY_CHANGES_MARKER =
  "read-only item changed files outside its ticket and run records";
/** Head of the block reason when a read-only item left the ticket results unwritten. */
export const READ_ONLY_RESPONSE_MARKER = "read-only item did not write the results in its ticket";

/** 変えたファイルを示すため、この理由は登録簿の既定の 200 字で切らない。 */
const READ_ONLY_REASON_MAX_LENGTH = 4000;
const MAX_LISTED_FILES = 50;

/** Length limit for a register reason: longer only for reasons that list the changed files. */
export function readOnlyReasonMaxLength(reason: string): number | undefined {
  return reason.includes(READ_ONLY_CHANGES_MARKER) ? READ_ONLY_REASON_MAX_LENGTH : undefined;
}

export type ReadOnlyItemCheck = {
  /** Why the run must stop because of changed files, or undefined. */
  changesFailure: () => string | undefined;
  /** Why the run must stop because the ticket has no results yet, or undefined. */
  responseFailure: () => string | undefined;
};

export type ReadOnlyItemCheckParams = {
  repoRoot: string;
  executionPath: string;
  registerPaths: RegisterPaths;
  item: PjrItem;
  ticketPath: string | null;
  /** Project worktree, or the repository root for an in-place run. */
  cwd: string;
  products: readonly ProductWorktree[];
};

function allowedPathPredicate(params: ReadOnlyItemCheckParams): (path: string) => boolean {
  const { repoRoot, registerPaths, ticketPath } = params;
  const relative = (path: string): string => repoRelativePath(repoRoot, path);
  const eventPath = registerEventFilePath(registerPaths.projectRegisterPath, params.item.id);
  const exact = new Set(
    [ticketPath, eventPath, registerPaths.pjrIndexPath]
      .filter((path): path is string => !!path)
      .map(relative),
  );
  const executionRel = relative(params.executionPath);
  const prefixes = [
    ...[registerPaths.generatedPath, registerPaths.controlsGeneratedPath].map(
      (path) => `${relative(path)}/`,
    ),
    ...taskRecordPrefixes(executionRel, params.item.id),
  ];
  return (path) =>
    exact.has(path) ||
    prefixes.some((prefix) => path.startsWith(prefix)) ||
    isRebuiltOrRootOwnedPath(path, executionRel);
}

/** Files committed on `head` since it left `target`. */
function committedPaths(root: string, target: string, head: string): string[] {
  return gitOutput(root, ["diff", "--name-only", "--no-renames", "-z", `${target}...${head}`])
    .split("\0")
    .filter(Boolean);
}

type RepoRoot = { root: string; label: (path: string) => string };

function repoRoots(params: ReadOnlyItemCheckParams): RepoRoot[] {
  return [
    { root: params.cwd, label: (path) => path },
    ...params.products
      .filter((product) => existsSync(product.path))
      .map((product) => ({
        root: product.path,
        label: (path: string) => `${product.name}:${path}`,
      })),
  ];
}

function fingerprint(root: string, path: string): string {
  const absolute = resolve(root, path);
  const stat = lstatSync(absolute, { throwIfNoEntry: false });
  if (!stat) return "absent";
  if (!stat.isFile()) return "other";
  return createHash("sha256").update(readFileSync(absolute)).digest("hex");
}

function snapshot(params: ReadOnlyItemCheckParams): Map<string, string> {
  return new Map(
    repoRoots(params).flatMap(({ root, label }) =>
      worktreeStatusPaths(root).map((path): [string, string] => [
        label(path),
        fingerprint(root, path),
      ]),
    ),
  );
}

function listFiles(paths: readonly string[]): string {
  const listed = paths.slice(0, MAX_LISTED_FILES).join(", ");
  const rest = paths.length - MAX_LISTED_FILES;
  return rest > 0 ? `${listed} and ${rest} more` : listed;
}

function createCheck(
  params: ReadOnlyItemCheckParams,
  changedPaths: () => string[],
): ReadOnlyItemCheck {
  const allowed = allowedPathPredicate(params);
  const ticket = params.ticketPath
    ? resolve(params.cwd, repoRelativePath(params.repoRoot, params.ticketPath))
    : undefined;
  return {
    changesFailure: () => {
      const paths = [...new Set(changedPaths())].filter((path) => !allowed(path)).sort();
      if (paths.length === 0) return undefined;
      return (
        `${READ_ONLY_CHANGES_MARKER}: ${listFiles(paths)}; next: restore these files and resume, ` +
        `or run "register update --id ${params.item.id} --no-read-only --commit" first if the item ` +
        `must change files`
      );
    },
    responseFailure: () => {
      // question・risk は調べた結果を result に書くため、個票の対応結果は求めない。
      if (registerItemCategory(params.item.type) !== "edit") return undefined;
      if (!ticket || !existsSync(ticket)) return undefined;
      if (!ticketResponseMissing(readFileSync(ticket, "utf8"))) return undefined;
      return `${READ_ONLY_RESPONSE_MARKER}; next: write what was found there and resume`;
    },
  };
}

/**
 * Check for a run in its own worktree. Everything on the exec branch and in the worktree belongs
 * to the run, so a resumed run is also checked against changes that an earlier attempt left.
 */
export function readOnlyWorktreeCheck(params: ReadOnlyItemCheckParams): ReadOnlyItemCheck {
  return createCheck(params, () => [
    ...repoRoots(params).flatMap(({ root, label }) => worktreeStatusPaths(root).map(label)),
    ...committedPaths(params.cwd, gitOutput(params.repoRoot, ["rev-parse", "HEAD"]).trim(), "HEAD"),
    ...params.products
      .filter((product) => existsSync(product.path))
      .flatMap((product) =>
        committedPaths(product.path, productIntegrationTarget(product), product.branch).map(
          (path) => `${product.name}:${path}`,
        ),
      ),
  ]);
}

/**
 * Check for an in-place run. Create it before the agent starts: the working tree may already hold
 * the user's changes, so only the files that differ from this moment are counted.
 */
export function readOnlyInPlaceCheck(params: ReadOnlyItemCheckParams): ReadOnlyItemCheck {
  const before = snapshot(params);
  return createCheck(params, () => {
    const after = snapshot(params);
    return [...new Set([...before.keys(), ...after.keys()])].filter(
      (path) => before.get(path) !== after.get(path),
    );
  });
}

/** Prompt section that tells the agent not to change files, appended after every other section. */
export function withReadOnlyItemPrompt(prompt: string, readOnly: boolean): string {
  if (!readOnly) return prompt;
  return `${prompt.trimEnd()}

# Read-only item

This register item is declared read-only (\`read_only: true\`). Investigate and write down what you
find; do not change anything else. This section takes precedence over any instruction above to
edit, fix, or format deliverables or product files.

- Paths written in the ticket and the plan are places to read, not places to change.
- The only file you may edit is the ticket of this item: its work items and results sections. Write
  the findings in the results section. Where the plan tells you to write the result file yourself,
  write that file as well.
- Do not create, edit, or delete any other file in the project or in a product repository. If you
  need scratch files, put them outside the repositories, not in \`tmp/\` either. The runner stops
  the run before integration when any other file has changed, and lists those files.
- If the investigation shows that something must be changed, describe the change in the results
  section instead of making it.
`;
}

/**
 * Prompt for a run that resumes after the declaration was removed. A resumed run reuses the plan of
 * the first run, which still tells the agent to change nothing.
 */
export function withReadOnlyRemovedPrompt(prompt: string): string {
  const declared = OUTPUT_LOCALES.some((locale) =>
    prompt.includes(sharedTranslator(locale)("plan.readOnly.lead")),
  );
  if (!declared) return prompt;
  return `${prompt.trimEnd()}

# Read-only declaration removed

The read-only declaration of this register item was removed after this plan was written. Ignore the
part of the plan that says the item is read-only: you may change the files that the done criteria
require.
`;
}

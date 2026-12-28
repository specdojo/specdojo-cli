import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GIT_OUTPUT_MAX_BUFFER, gitEnvironment, gitOutput, gitResult } from "../shared/git.js";
import { assertGitNotRefused } from "../shared/git-pointer.js";
import {
  resolveRoutineLeaseTarget,
  resolveSyncBranchTargets,
  type RegisterBranchTarget,
} from "../shared/register-branch.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { loadConfig } from "../shared/specdojo-config.js";
import { registerTranslator } from "./messages/index.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";
import { validateRegisterEventDocs } from "./events.js";
import { validateRegisterItemDocs } from "./item.js";

const ZERO_OBJECT = /^0+$/u;

export type RegisterPushCheckInput = {
  /** 検査する commit（push する先端）。 */
  commit: string;
  /** push 先の現在の先端。省略または全 0 のときは、リモートにまだない commit だけを調べる。 */
  base?: string;
  /** push 先の ref（`refs/heads/...`）。指定し、register のブランチと違うときは検査しない。 */
  remoteRef?: string;
};

export type RegisterPushCheckResult =
  | { status: "disabled" }
  | { status: "skipped"; reason: string }
  | {
      status: "checked";
      target: RegisterBranchTarget;
      scopeViolations: string[];
      shapeViolations: string[];
    };

/** 専用ブランチの範囲（`scope` の置き場）の外にあるパスを返す。 */
export function findOutOfScopePaths(
  target: Pick<RegisterBranchTarget, "scope">,
  paths: readonly string[],
): string[] {
  return paths.filter((path) => !target.scope.some((prefix) => path.startsWith(`${prefix}/`)));
}

/** 個票とイベントの対応・イベントの形・個票の形を検査する。`registerDir` は個票の置き場。 */
export function validateRegisterShape(registerDir: string, timeZone: string): string[] {
  return [
    ...validateRegisterItemDocs(registerDir).errors,
    ...validateRegisterEventDocs(registerDir, timeZone),
  ];
}

function splitPaths(output: string): string[] {
  return output.split("\0").filter(Boolean);
}

function commitsToCheck(target: RegisterBranchTarget, input: RegisterPushCheckInput): string[] {
  const range =
    input.base && !ZERO_OBJECT.test(input.base)
      ? [`${input.base}..${input.commit}`]
      : [input.commit, "--not", `--remotes=${target.remote}`];
  const lines = gitOutput(target.repoRoot, ["rev-list", "--parents", ...range, "--"]).trim();
  return lines ? lines.split("\n") : [];
}

/**
 * リモートの統合ブランチ（`refs/remotes/<remote>/<integration_branch>`）の先端。手元に無ければ
 * undefined で、統合ブランチの取り込み（`register branch-refresh`）を許さない。
 */
export function remoteIntegrationTip(target: RegisterBranchTarget): string | undefined {
  const { config } = loadConfig(target.repoRoot);
  const project = config?.projects[target.projectId] ?? {};
  const branch = resolveProjectIntegrationBranch(target.projectId, project);
  const result = gitResult(target.repoRoot, [
    "rev-parse",
    "--verify",
    "--quiet",
    `refs/remotes/${target.remote}/${branch}^{commit}`,
  ]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

function isAncestor(target: RegisterBranchTarget, ancestor: string, descendant: string): boolean {
  return (
    gitResult(target.repoRoot, ["merge-base", "--is-ancestor", ancestor, descendant]).status === 0
  );
}

function changedPaths(
  target: RegisterBranchTarget,
  from: string | undefined,
  to: string,
): string[] {
  return splitPaths(
    gitOutput(
      target.repoRoot,
      from
        ? ["diff", "--name-only", "-z", "--no-renames", from, to]
        : ["diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "-z", to],
    ),
  );
}

/**
 * 1 つの commit の範囲の外の変更。統合ブランチの取り込み（PJR-QJ33）は次の 2 つだけを許す。
 * - リモートの統合ブランチにすでにある commit（取り込みで一緒に届く develop の commit）。
 * - 親が 2 つで、2 つ目の親がリモートの統合ブランチにある merge。範囲の外は 2 つ目の親と同じ
 *   内容でなければならず、merge で範囲の外を書き換えていれば、2 つ目の親との差を違反にする。
 */
function commitScopeViolations(
  target: RegisterBranchTarget,
  parents: readonly string[],
  integration: string | undefined,
): string[] {
  const [commit, firstParent, ...otherParents] = parents as [string, ...string[]];
  if (integration && isAncestor(target, commit, integration)) return [];
  const merged = otherParents.length === 1 ? otherParents[0] : undefined;
  const from =
    merged && integration && isAncestor(target, merged, integration) ? merged : firstParent;
  // commit ごとに調べる。正味の差分では、無関係な変更とその取り消しが隠れてしまう。
  return findOutOfScopePaths(target, changedPaths(target, from, commit)).map(
    (path) => `${commit.slice(0, 12)}: ${path}`,
  );
}

function scopeViolations(target: RegisterBranchTarget, input: RegisterPushCheckInput): string[] {
  const integration = remoteIntegrationTip(target);
  return commitsToCheck(target, input).flatMap((line) =>
    commitScopeViolations(target, line.split(" "), integration),
  );
}

function shapeViolations(target: RegisterBranchTarget, commit: string, timeZone: string): string[] {
  // exec-events と routine のブランチは登録簿を変えないため、個票とイベントの形は調べない。
  if (!target.scope.includes(target.registerPath)) return [];
  if (
    gitResult(target.repoRoot, ["cat-file", "-e", `${commit}:${target.registerPath}`]).status !== 0
  ) {
    return [];
  }
  assertGitNotRefused(target.repoRoot);
  const archive = spawnSync(
    "git",
    ["-C", target.repoRoot, "archive", "--format=tar", commit, "--", target.registerPath],
    { env: gitEnvironment(), maxBuffer: GIT_OUTPUT_MAX_BUFFER },
  );
  if (archive.status !== 0) {
    throw new Error(`git archive ${commit} failed: ${String(archive.stderr ?? "")}`.trim());
  }
  const directory = mkdtempSync(join(tmpdir(), "specdojo-register-push-"));
  try {
    const extract = spawnSync("tar", ["-x", "-C", directory], { input: archive.stdout });
    if (extract.status !== 0) {
      throw new Error(`tar extract failed: ${String(extract.stderr ?? "")}`.trim());
    }
    return validateRegisterShape(join(directory, target.registerPath), timeZone);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** `remoteRef` が指す専用ブランチ。省略時は register のブランチ。どれでもなければ undefined。 */
export function pushCheckTarget(
  targets: readonly RegisterBranchTarget[],
  remoteRef: string | undefined,
): RegisterBranchTarget | undefined {
  if (!remoteRef) return targets.find((target) => target.kind === "register");
  return targets.find((target) => remoteRef === `refs/heads/${target.branch}`);
}

/**
 * 専用ブランチ（register / exec-events / routine）へ push する commit を検査する（4a）。範囲の外のファイルを
 * 含む commit と、register のブランチでは先端の個票・イベントの形の違反を返す。hook（pre-push）と
 * CI の両方がこの関数を使う。
 */
export function checkRegisterPush(
  projectId: string,
  timeZone: string,
  input: RegisterPushCheckInput,
): RegisterPushCheckResult {
  const targets = resolveSyncBranchTargets(projectId);
  if (!targets.length) return { status: "disabled" };
  const lease = resolveRoutineLeaseTarget(projectId);
  const target = pushCheckTarget([...targets, ...(lease ? [lease] : [])], input.remoteRef);
  if (!target) {
    const branches = targets.map((entry) => entry.branch).join(", ");
    return { status: "skipped", reason: `${input.remoteRef} is not ${branches}` };
  }
  return {
    status: "checked",
    target,
    scopeViolations: scopeViolations(target, input),
    shapeViolations: shapeViolations(target, input.commit, timeZone),
  };
}

/** 違反ごとに、どのファイルのどこが違うかと直し方を添えた報告を組み立てる。 */
export function formatRegisterPushReport(
  target: Pick<RegisterBranchTarget, "registerPath" | "scope" | "branch">,
  result: { scopeViolations: readonly string[]; shapeViolations: readonly string[] },
  locale?: OutputLocale,
): string {
  const t = registerTranslator(locale);
  const { branch } = target;
  const lines: string[] = [];
  if (result.scopeViolations.length) {
    const scope = target.scope.map((prefix) => `${prefix}/`).join(t("push.scopeSeparator"));
    lines.push(
      t("push.scopeHeading", { branch }),
      ...result.scopeViolations.map((violation) => `  ${violation}`),
      t("push.scopeFix", { branch, scope }),
      `  ${t("push.scopeFixDetail")}`,
    );
  }
  if (result.shapeViolations.length) {
    lines.push(
      t("push.shapeHeading", { path: target.registerPath }),
      ...result.shapeViolations.map((violation) => `  ${violation}`),
      t("push.shapeFix"),
      `  ${t("push.shapeFixDetail")}`,
    );
  }
  return lines.join("\n");
}

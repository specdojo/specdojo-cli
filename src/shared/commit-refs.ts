// commit の文の `Refs:` が指す項目の読み方（PJR-PAA8）。次の 3 つの形を読む。
//
// - `PJR-XXXX`
// - `<project-id>:PJR-XXXX`
// - `<リポジトリの値>/<project-id>:PJR-XXXX`（値は 6 桁の英数字。この版は書かずに読むだけ）
//
// project ID が重ならないのは 1 つのプロジェクトリポジトリの中だけなので、値の付いた形は、値が自分の
// ものと分かったときだけ自分の項目とみなす。

import { gitProbe, gitResult } from "./git.js";

const REPOSITORY_ID = "[0-9A-Za-z]{6}";

/** `Refs:` に付いた値が、自分のプロジェクトリポジトリのものか。 */
export type OwnRepositoryCheck = (repositoryId: string) => boolean;

/** 自分の値が分からないときの判定。値の付いた `Refs:` を自分のものとみなさない。 */
export const unknownRepository: OwnRepositoryCheck = () => false;

// runner と register の記帳が `Refs:` と一緒に書く行。人が書いた commit は別のリポジトリの項目も
// 並べられるため、自分の値の根拠にしない。
const RECORDED_LINE =
  "^(Register-Event|Exec-Event|Integrated-Exec-Commit|Transition|Executor|Reporter): ";

function readRecordedRepositoryId(projectRoot: string): string | undefined {
  const hasHead = gitProbe(projectRoot, ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;
  const result = gitResult(projectRoot, [
    "log",
    "--max-count=1",
    "--format=%B",
    "--extended-regexp",
    "--all-match",
    `--grep=^Refs: ${REPOSITORY_ID}/[^/:[:space:]]+:`,
    `--grep=${RECORDED_LINE}`,
    "--branches",
    "--remotes",
    ...(hasHead ? ["HEAD"] : []),
    "--",
  ]);
  if (result.status !== 0) return undefined;
  const lines = String(result.stdout).trimEnd().split("\n");
  // 記帳の `Refs:` は文の最後の行にある。
  return new RegExp(`^Refs: (${REPOSITORY_ID})/[^/:\\s]+:`, "u").exec(lines.at(-1) ?? "")?.[1];
}

/**
 * プロジェクトリポジトリの値を、その履歴にある最も新しい記帳の commit から知る判定。値を書く版は
 * プロジェクトの記帳にも同じ値を書くため、設定の値を知らないこの版でも、自分の commit と別の
 * リポジトリの commit を分けられる。記帳が無ければ、どの値も自分のものとみなさない。履歴は、値の
 * 付いた `Refs:` に初めて出会ったときに 1 度だけ読む。
 */
export function ownRepositoryCheck(projectRoot: string | undefined): OwnRepositoryCheck {
  if (projectRoot === undefined) return unknownRepository;
  let own: { id: string | undefined } | undefined;
  return (repositoryId) => {
    own ??= { id: readRecordedRepositoryId(projectRoot) };
    return repositoryId === own.id;
  };
}

const TASK_REFS_LINE = new RegExp(
  `^Refs: (?:${REPOSITORY_ID}/(?=[^\\s/:]+:))?([A-Za-z0-9]\\S*)$`,
  "u",
);

/**
 * `Refs:` の行が指す register の項目か schedule の task の ID。project の修飾は残し、リポジトリの値は
 * 外す。
 */
export function refsLineTaskId(line: string): string | undefined {
  return TASK_REFS_LINE.exec(line)?.[1];
}

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&");
}

/** 1 つの項目だけを指す `Refs:` の行に一致する正規表現（`git log -E --grep` と共通の書き方）。 */
function itemRefsLine(projectId: string, itemId: string): string {
  const project = escapeRegExp(projectId.trim());
  return `^Refs: ((${REPOSITORY_ID})/)?(${project}:)?${escapeRegExp(itemId.trim())}$`;
}

/** commit の文に、この project の `itemId` だけを指す `Refs:` の行があるか。 */
export function refersToItem(
  message: string,
  projectId: string,
  itemId: string,
  isOwnRepository: OwnRepositoryCheck = unknownRepository,
): boolean {
  const pattern = new RegExp(itemRefsLine(projectId, itemId), "u");
  return message.split("\n").some((line) => {
    const match = pattern.exec(line);
    if (!match) return false;
    const [, , repositoryId, project] = match;
    if (repositoryId === undefined) return true;
    // 値は project ID と一緒にだけ書く。
    return project !== undefined && isOwnRepository(repositoryId);
  });
}

/** HEAD からたどれる、この項目の merge でない commit の題名（新しい順）。 */
export function itemCommitSubjectsFromHead(
  repoPath: string,
  projectId: string,
  itemId: string,
  isOwnRepository?: OwnRepositoryCheck,
): string[] {
  const result = gitResult(repoPath, [
    "log",
    "HEAD",
    "--no-merges",
    "--format=%s%x1f%B%x1e",
    "--extended-regexp",
    `--grep=${itemRefsLine(projectId, itemId)}`,
  ]);
  if (result.status !== 0) return [];
  return String(result.stdout)
    .split("\u001e")
    .flatMap((record) => {
      const separator = record.indexOf("\u001f");
      if (separator < 0) return [];
      const message = record.slice(separator + 1);
      return refersToItem(message, projectId, itemId, isOwnRepository)
        ? [record.slice(0, separator).trim()]
        : [];
    });
}

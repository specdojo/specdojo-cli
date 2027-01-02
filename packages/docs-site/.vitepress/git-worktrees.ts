import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import * as path from "node:path";

// 作業ツリーのブランチと、そのブランチが示す project を調べる。docs-site は specdojo CLI と別の package の
// ため、CLI（src/shared/git-pointer.ts・project-selection.ts）の規則のうち要るものだけを写す。
// Git の管理のファイルを読むだけで、書き込まない。

const HEADS_PREFIX = "refs/heads/";
// refs を reftable の形式で持つリポジトリの HEAD。ブランチの名前は Git に聞く。
const REFTABLE_HEAD = `${HEADS_PREFIX}.invalid`;

export type GitWorktree = { root: string; branch: string | undefined };

function readText(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function gitDirectories(root: string): { gitDir: string; commonDir: string } | undefined {
  const dotGit = path.join(root, ".git");
  if (!existsSync(dotGit)) return undefined;
  if (statSync(dotGit).isDirectory()) return { gitDir: dotGit, commonDir: dotGit };
  const pointer = /^gitdir:\s*(.+?)\s*$/m.exec(readText(dotGit) ?? "")?.[1];
  if (!pointer) return undefined;
  const gitDir = path.resolve(root, pointer);
  const common = readText(path.join(gitDir, "commondir"))?.trim();
  return { gitDir, commonDir: common ? path.resolve(gitDir, common) : gitDir };
}

function readBranch(root: string, gitDir: string, commonDir: string): string | undefined {
  const ref = /^ref: (\S+)\s*$/.exec(readText(path.join(gitDir, "HEAD")) ?? "")?.[1];
  if (!ref?.startsWith(HEADS_PREFIX)) return undefined;
  if (ref === REFTABLE_HEAD) {
    const head = spawnSync("git", ["-C", root, "symbolic-ref", "-q", "HEAD"], { encoding: "utf8" });
    const name = head.status === 0 ? head.stdout.trim() : "";
    return name.startsWith(HEADS_PREFIX) ? name.slice(HEADS_PREFIX.length) : undefined;
  }
  // commit の無いブランチは、CLI と同じく project の判定に使わない。
  const hasCommit =
    existsSync(path.join(commonDir, ...ref.split("/"))) ||
    (readText(path.join(commonDir, "packed-refs")) ?? "")
      .split(/\r?\n/)
      .some((line) => line.endsWith(` ${ref}`));
  return hasCommit ? ref.slice(HEADS_PREFIX.length) : undefined;
}

export function checkedOutBranch(root: string): string | undefined {
  const directories = gitDirectories(path.resolve(root));
  return directories && readBranch(root, directories.gitDir, directories.commonDir);
}

// root と同じリポジトリの作業ツリー（主の作業ツリーと linked worktree）。消えたものは除く。
export function listWorktrees(root: string): GitWorktree[] {
  const commonDir = gitDirectories(path.resolve(root))?.commonDir;
  if (!commonDir) return [];
  const worktrees: GitWorktree[] = [];
  const add = (worktreeRoot: string, gitDir: string): void => {
    if (!existsSync(path.join(worktreeRoot, ".git"))) return;
    worktrees.push({
      root: worktreeRoot,
      branch: readBranch(worktreeRoot, gitDir, commonDir),
    });
  };
  if (path.basename(commonDir) === ".git") add(path.dirname(commonDir), commonDir);
  const linked = path.join(commonDir, "worktrees");
  for (const name of existsSync(linked) ? readdirSync(linked).sort() : []) {
    const gitDir = path.join(linked, name);
    // 中身は <作業ツリー>/.git の絶対パスか、gitDir からの相対パス。
    const pointer = readText(path.join(gitDir, "gitdir"))?.trim();
    if (pointer) add(path.dirname(path.resolve(gitDir, pointer)), gitDir);
  }
  return worktrees;
}

type ProjectBranches = Readonly<Record<string, { integration_branch?: unknown }>>;

export function integrationBranchOf(
  projectId: string,
  project: { integration_branch?: unknown } | undefined,
): string {
  const declared = project?.integration_branch;
  return (typeof declared === "string" ? declared.trim() : "") || `project/${projectId}/develop`;
}

function projectIdForBranch(projects: ProjectBranches, branch: string): string | undefined {
  const ids = Object.keys(projects);
  const integrating = ids.filter((id) => integrationBranchOf(id, projects[id]) === branch);
  if (integrating.length > 0) return integrating.length === 1 ? integrating[0] : undefined;
  return ids
    .filter((id) =>
      [`project/${id}/`, `feature/${id}/`, `exec/${id}-`].some((prefix) =>
        branch.startsWith(prefix),
      ),
    )
    .sort((left, right) => right.length - left.length)[0];
}

// この作業ツリーの project。CLI で --project を省いたときと同じ順（SPECDOJO_PROJECT・ブランチ・
// current_project・設定の先頭）で選ぶ。
export function selectWorkspaceProject(
  config: { current_project?: unknown; projects: ProjectBranches },
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const fromEnv = env.SPECDOJO_PROJECT?.trim();
  if (fromEnv) return fromEnv;
  const branch = checkedOutBranch(root);
  const fromBranch = branch === undefined ? undefined : projectIdForBranch(config.projects, branch);
  if (fromBranch) return fromBranch;
  const current = config.current_project;
  return (typeof current === "string" && current.trim()) || Object.keys(config.projects)[0];
}

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import {
  getProjectExecutionPath,
  getProjectRepos,
  readConfigWithLocal,
  selectConfigProjectId,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";

// agent の `specdojo git -- -C <path>` で読める範囲の判定。範囲の外のリポジトリの設定から外部の
// コマンド（fsmonitor など）が動かないよう、Git は起動せず、`.git` のファイルだけを読んで決める。

type WorkTree = {
  /** 作業ツリーの最上位の実体のパス。 */
  root: string;
  /** 本体と worktree が共有する Git ディレクトリの実体のパス。同じリポジトリかどうかはこれで比べる。 */
  commonDir: string;
  /** Git に登録された作業ツリーか。`.git` だけを別の場所へ向けた置き場では false。 */
  registered: boolean;
};

type ReadableRepo = { name: string; path: string; tree?: WorkTree };

type AgentReadScope = {
  repos: ReadableRepo[];
  /** `external_projects` に宣言した作業ツリーの実体のパス。 */
  external: { alias: string; path: string; root?: string }[];
};

function readLine(path: string): string {
  return readFileSync(path, "utf8").split(/\r?\n/u)[0].trim();
}

/** Git が、その場所そのものを Git ディレクトリ（bare、`.git` の中）とみなす形か。 */
function isGitDirectory(dir: string): boolean {
  return (
    existsSync(join(dir, "HEAD")) &&
    (existsSync(join(dir, "commondir")) ||
      (existsSync(join(dir, "objects")) && existsSync(join(dir, "refs"))))
  );
}

function readWorkTree(root: string, dotGit: string): WorkTree {
  const isDirectory = statSync(dotGit).isDirectory();
  const gitFile = isDirectory ? "" : readLine(dotGit);
  if (!isDirectory && !gitFile.startsWith("gitdir:")) throw new Error(`Invalid .git: ${dotGit}`);
  const gitDir = realpathSync.native(
    isDirectory ? dotGit : resolve(root, gitFile.slice("gitdir:".length).trim()),
  );
  const commonFile = join(gitDir, "commondir");
  if (!existsSync(commonFile)) {
    return { root, commonDir: gitDir, registered: isDirectory && gitDir === dotGit };
  }
  const commonDir = realpathSync.native(resolve(gitDir, readLine(commonFile)));
  const backLink = realpathSync.native(resolve(gitDir, readLine(join(gitDir, "gitdir"))));
  return {
    root,
    commonDir,
    registered: dirname(gitDir) === join(commonDir, "worktrees") && backLink === dotGit,
  };
}

/** `path`（実体のパス）を含む作業ツリー。Git と同じく上へたどり、最初に見つかった Git で決める。 */
function workTreeAt(path: string): WorkTree | undefined {
  let dir = path;
  while (true) {
    const dotGit = join(dir, ".git");
    if (existsSync(dotGit)) {
      try {
        return readWorkTree(dir, dotGit);
      } catch {
        return undefined;
      }
    }
    if (isGitDirectory(dir)) return undefined;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function realDirectory(path: string): string | undefined {
  try {
    const real = realpathSync.native(path);
    return statSync(real).isDirectory() ? real : undefined;
  } catch {
    return undefined;
  }
}

function isWithin(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * `cwd` で起動した Git が、`path` をその作業ツリーの中とみなすか。Git と同じく `..` は文字列のまま畳み、
 * 絶対パスは、途中のどこかの実体が作業ツリーの最上位なら中とする。作業ツリーが無ければ false。
 */
export function isInAgentWorkTree(path: string, cwd: string): boolean {
  const dir = realDirectory(cwd);
  const root = dir ? workTreeAt(dir)?.root : undefined;
  if (!dir || !root) return false;
  if (!isAbsolute(path)) return isWithin(root, resolve(dir, path));
  let current = resolve(path);
  while (realDirectory(current) !== root) {
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
  return true;
}

/**
 * 対象 project。runner は agent の起動時に `SPECDOJO_EXECUTION_PATH` を必ず絶対パスで渡すため、
 * 作業の場所がプロダクトの作業ツリーでも、その置き場から project の設定までさかのぼれる。
 */
function agentProject(
  cwd: string,
  projectOption: string | undefined,
  env: NodeJS.ProcessEnv,
): { rootDir: string; config: SpecDojoConfig | null; projectId: string } {
  const executionPath = env.SPECDOJO_EXECUTION_PATH?.trim();
  const rootDir = specdojoRootDir(executionPath ? resolve(cwd, executionPath) : cwd);
  const config = readConfigWithLocal(rootDir);
  const running = executionPath
    ? Object.entries(config?.projects ?? {}).find(
        ([, project]) =>
          resolve(rootDir, getProjectExecutionPath(project)) === resolve(cwd, executionPath),
      )?.[0]
    : undefined;
  const requested = projectOption?.trim();
  if (running && requested && requested !== running) {
    throw new Error(`--project ${requested} (this run works on ${running})`);
  }
  const projectId = running ?? selectConfigProjectId(config, projectOption, rootDir);
  if (config && projectId && !Object.hasOwn(config.projects, projectId)) {
    throw new Error(`the unknown project ${projectId}`);
  }
  return { rootDir, config, projectId };
}

function agentReadScope(
  cwd: string,
  projectOption: string | undefined,
  env: NodeJS.ProcessEnv,
): AgentReadScope {
  const { rootDir, config, projectId } = agentProject(cwd, projectOption, env);
  // 宣言の `path` は本体の作業ツリーから数える。task 用の worktree も同じ Git に属する。
  const mainRoot = repositoryIdentityRoot(rootDir);
  const projectReal = realDirectory(rootDir);
  const project = config?.projects[projectId];
  return {
    repos: [
      { name: "project", path: mainRoot, tree: projectReal ? workTreeAt(projectReal) : undefined },
      ...(project ? getProjectRepos(project) : []).map((repo) => {
        const path = resolve(mainRoot, repo.path);
        const real = realDirectory(path);
        const tree = real ? workTreeAt(real) : undefined;
        // Git のリポジトリでない `path` が、それを含む別のリポジトリを通すことにならないようにする。
        return { name: repo.name, path, ...(tree?.root === real ? { tree } : {}) };
      }),
    ],
    external: Object.entries(config?.external_projects ?? {}).flatMap(([alias, entry]) => {
      const path = realDirectory(resolve(mainRoot, entry.path));
      return path ? [{ alias, path, root: workTreeAt(path)?.root }] : [];
    }),
  };
}

export type AgentReadLocation = { path: string } | { refused: string };

/**
 * agent の `-C <target>` の先を読めるか。読めるときは実体のパスを、読めないときは拒む理由
 * （`specdojo git refuses` に続く文）を返す。
 */
export function resolveAgentReadLocation(
  target: string,
  options: { cwd: string; project?: string; env?: NodeJS.ProcessEnv },
): AgentReadLocation {
  const cwd = resolve(options.cwd);
  let scope: AgentReadScope;
  try {
    scope = agentReadScope(cwd, options.project, options.env ?? process.env);
  } catch (error) {
    return { refused: error instanceof Error ? error.message : String(error) };
  }
  const readable = scope.repos.map((repo) => `${repo.name} (${repo.path})`).join(", ");
  const refuse = (reason: string): AgentReadLocation => ({
    refused: `-C ${target}, which is ${reason}; -C can read any work tree of: ${readable}`,
  });

  // `..` は、シンボリックリンクをたどった後に OS が解釈する。文字列のまま畳まずに実体を求める。
  const real = realDirectory(isAbsolute(target) ? target : `${cwd}${sep}${target}`);
  if (!real) return refuse("not an existing directory");
  const tree = workTreeAt(real);
  if (!tree) return refuse("not inside a Git work tree");
  const external = scope.external.find(
    (entry) => entry.root === tree.root && isWithin(entry.path, real),
  );
  if (external) return refuse(`the work tree of external project ${external.alias}`);
  const readableTree = scope.repos.some(
    (repo) =>
      repo.tree?.commonDir === tree.commonDir && (tree.registered || repo.tree.root === tree.root),
  );
  return readableTree ? { path: real } : refuse("not a work tree of a declared repository");
}

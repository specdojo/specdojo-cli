import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import * as path from "node:path";
import { renderProjectPage } from "./default-index-pages.js";
import type { DocsMount } from "./docs-mount.js";
import { loadExternalProjects } from "./external-links.js";
import { integrationBranchOf, listWorktrees, selectWorkspaceProject } from "./git-worktrees.js";
import {
  LOCAL_CONFIG_ENV,
  PRODUCT_DOCS_RELATIVE_DIR,
  PRODUCT_REPOS_ENV,
  SHARED_CONFIG_RELATIVE_PATH,
  defaultIndexPage,
  loadProductRepos,
  resolveMainWorkingTreeRoot,
} from "./product-repos.js";
import type { ProductRepo, StagedProductRepo, Warn } from "./product-repos.js";

// 統括の project（`coordinator.manages` を持つ project）の文書サイト。
//
// dev では、管理する project の文書と、それぞれの repos のプロダクト文書を閲覧用ツリーへ取り込む。
// 公開用の build では取り込まず、利用リポジトリの中にある管理する project の文書とその名前も載せない。
// 公開しないリポジトリの文書が公開物に混ざるのを防ぐためである。
//
// 宣言の読み方は CLI（src/coordinator/collect.ts の resolveManagedProjects）と同じで、manages の値は
// 同じリポジトリの project ID か external_projects の別名である。管理する側には何も書き込まない。

// bin が dev で "1" を入れる。`--without-managed-projects` を付けると "0" になる。
export const MANAGED_PROJECTS_ENV = "SPECDOJO_DOCS_MANAGED_PROJECTS";

const PROJECTS_SITE_DIR = "docs/ja/projects";

export type SiteProject = {
  // manages に書いた値（利用リポジトリ自身の project では project ID）。
  label: string;
  projectId: string;
  // 画面に出す名前。
  text: string;
  // 同じリポジトリかを比べる鍵（主の作業ツリーの実パス）。
  repositoryKey: string;
  // 文書を読む作業ツリーのルートと、そこから見た project のフォルダ（区切りは "/"）。
  treeRoot: string;
  baseDir: string;
  // 閲覧用ツリーでの置き場所（"docs/..."）。
  siteDir: string;
  // 利用リポジトリの外から取り込むか。false は利用リポジトリの docs/ にそのままある。
  isMounted: boolean;
};

export type SiteProduct = {
  // URL に使う名前（"docs/ja/product/<name>"）。利用リポジトリ自身のプロダクトでは空文字。
  name: string;
  label: string;
  root: string;
  repositoryKey: string;
  siteDir: string;
  isMounted: boolean;
  // このプロダクトを使う project と、その project が repos に書いた名前。
  users: { project: SiteProject; name: string }[];
};

export type CoordinatorDocs = {
  coordinatorId: string;
  // 管理する project を表示するか。false では下の projects と products は空になる。
  isIncluded: boolean;
  // 利用リポジトリの docs/ から載せないフォルダと、入口のページを作らない project。
  excludedDirs: string[];
  excludedProjects: ReadonlySet<string>;
  // manages に書いた external_projects の別名。
  managedAliases: ReadonlySet<string>;
  projects: SiteProject[];
  products: SiteProduct[];
  mounts: DocsMount[];
};

type ProjectConfig = Record<string, unknown>;
type SiteConfig = { current_project?: unknown; projects: Record<string, ProjectConfig> };

const defaultWarn: Warn = (message) => console.warn(`[coordinator] ${message}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOf(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function readConfig(root: string): SiteConfig | undefined {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(path.join(root, SHARED_CONFIG_RELATIVE_PATH), "utf8"),
    );
    if (!isRecord(parsed) || !isRecord(parsed.projects)) return undefined;
    const projects = Object.entries(parsed.projects).filter(
      (entry): entry is [string, ProjectConfig] => isRecord(entry[1]),
    );
    return { current_project: parsed.current_project, projects: Object.fromEntries(projects) };
  } catch {
    return undefined;
  }
}

function realPath(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

export function repositoryKeyOf(root: string): string {
  return realPath(resolveMainWorkingTreeRoot(root));
}

function isDirectory(target: string): boolean {
  return existsSync(target) && statSync(target).isDirectory();
}

// root の中の、実体も root の中にあるフォルダか。リポジトリの外を指すリンクをたどらないための判定。
function isContainedDirectory(root: string, relativeDir: string): boolean {
  const target = path.join(root, relativeDir);
  if (!isDirectory(target)) return false;
  const relative = path.relative(realPath(root), realPath(target));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

// 別のリポジトリの設定に、この作業ツリーの手元の設定を重ねない。
export function envForRepository(
  env: NodeJS.ProcessEnv,
  isSameRepository: boolean,
): NodeJS.ProcessEnv {
  const { [PRODUCT_REPOS_ENV]: _repos, [LOCAL_CONFIG_ENV]: localConfig, ...rest } = env;
  return isSameRepository && localConfig !== undefined
    ? { ...rest, [LOCAL_CONFIG_ENV]: localConfig }
    : rest;
}

function projectBaseDir(projectId: string, project: ProjectConfig | undefined): string {
  const base = textOf(project?.base_path) ?? `${PROJECTS_SITE_DIR}/${projectId}`;
  return path.posix.normalize(base.replace(/\\/g, "/")).replace(/\/+$/, "");
}

// 利用リポジトリの docs/ にある project のフォルダ。docs/<言語>/projects/<id> なら、ほかの言語も含める。
function ownProjectDirs(projectId: string, project: ProjectConfig | undefined): string[] {
  const base = projectBaseDir(projectId, project);
  const localized = /^docs\/(?:ja|en)\/(.+)$/.exec(base)?.[1];
  return localized ? [`docs/ja/${localized}`, `docs/en/${localized}`] : [base];
}

type ResolvedTree = { treeRoot: string; baseDir: string; config: ProjectConfig | undefined };

// 統合ブランチの作業ツリーから project の文書の場所を決める。決まらないときは理由を返す。
function resolveProjectTree(
  repositoryRoot: string,
  projectId: string,
  declared: ProjectConfig,
  fallbackRoot: string | undefined,
): ResolvedTree | string {
  const branch = integrationBranchOf(projectId, declared);
  const worktree = listWorktrees(repositoryRoot).find((candidate) => candidate.branch === branch);
  const treeRoot = worktree?.root ?? fallbackRoot;
  if (!treeRoot) {
    return `integration branch "${branch}" is not checked out in any work tree of ${repositoryRoot}`;
  }
  const config = readConfig(treeRoot)?.projects[projectId] ?? declared;
  const baseDir = projectBaseDir(projectId, config);
  if (!isContainedDirectory(treeRoot, baseDir)) {
    const reason = worktree ? "" : ` (integration branch "${branch}" is not checked out)`;
    return `${path.join(treeRoot, baseDir)} is not a folder inside the repository${reason}`;
  }
  return { treeRoot, baseDir, config };
}

// taken に無い名前を選び、taken へ足す。
function uniqueName(candidates: readonly string[], isTaken: (name: string) => boolean): string {
  for (const candidate of candidates) if (!isTaken(candidate)) return candidate;
  const base = candidates.at(-1)!;
  for (let index = 2; ; index += 1) {
    if (!isTaken(`${base}-${index}`)) return `${base}-${index}`;
  }
}

function toUrlName(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project"
  );
}

function executionDirsOf(config: ProjectConfig | undefined): string[] {
  const declared = path.posix.normalize(
    (textOf(config?.execution_path) ?? "execution").replace(/\\/g, "/"),
  );
  return [...new Set(["execution", declared.replace(/^\.\/|\/+$/g, "")])];
}

// 利用リポジトリの project が統括でなければ undefined を返す。文書サイトの動きは今までどおりになる。
export function resolveCoordinatorDocs(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  warn: Warn = defaultWarn,
): CoordinatorDocs | undefined {
  const root = path.resolve(workspaceRoot);
  const config = readConfig(root);
  const coordinatorId = config && selectWorkspaceProject(config, root, env);
  const coordinator = coordinatorId ? config.projects[coordinatorId] : undefined;
  const declaration = coordinator?.coordinator;
  if (!coordinatorId || !isRecord(declaration) || !Array.isArray(declaration.manages)) {
    return undefined;
  }
  const manages = [
    ...new Set(declaration.manages.map(textOf).filter((value) => value !== undefined)),
  ].filter((value) => value !== coordinatorId);
  if (manages.length === 0) return undefined;

  const isRequested = env.SPECDOJO_DOCS_COMMAND === "dev" && env[MANAGED_PROJECTS_ENV] !== "0";
  const isProjectsScope = env.SPECDOJO_DOCS_SCOPE?.trim() === "projects";
  const isIncluded = isRequested && !isProjectsScope;
  if (isRequested && isProjectsScope) {
    warn('managed projects are not shown because SPECDOJO_DOCS_SCOPE is "projects"');
  }
  const ownKey = repositoryKeyOf(root);
  const managedHere = manages.filter((id) => Object.hasOwn(config.projects, id));
  const managedAliases = new Set(manages.filter((id) => !Object.hasOwn(config.projects, id)));
  const exclude = (ids: readonly string[]) => ({
    excludedDirs: ids.flatMap((id) => ownProjectDirs(id, config.projects[id])),
    excludedProjects: new Set(ids),
  });
  const common = { coordinatorId, isIncluded, managedAliases };
  if (!isIncluded) {
    return { ...common, ...exclude(managedHere), projects: [], products: [], mounts: [] };
  }

  const projects: SiteProject[] = [];
  const projectConfigs = new Map<SiteProject, ProjectConfig | undefined>();
  const addProject = (project: SiteProject, projectConfig: ProjectConfig | undefined): void => {
    projects.push(project);
    projectConfigs.set(project, projectConfig);
  };
  const addOwnProject = (id: string): void => {
    const baseDir = projectBaseDir(id, config.projects[id]);
    addProject(
      {
        label: id,
        projectId: id,
        text: id,
        repositoryKey: ownKey,
        treeRoot: root,
        baseDir,
        siteDir: baseDir,
        isMounted: false,
      },
      config.projects[id],
    );
  };
  // 統括を先頭に置き、利用リポジトリの文書から書いた wikilink の基点にする。
  addOwnProject(coordinatorId);
  for (const id of Object.keys(config.projects)) {
    if (id === coordinatorId || managedHere.includes(id)) continue;
    if (isContainedDirectory(root, projectBaseDir(id, config.projects[id]))) addOwnProject(id);
  }

  const externals = new Map(
    loadExternalProjects(root, env, warn).map((project) => [project.alias, project]),
  );
  const ownProjects: string[] = [];
  const usedSiteDirs = new Set<string>();
  for (const label of manages) {
    const skip = (reason: string): void => warn(`skip managed project "${label}": ${reason}`);
    const isHere = Object.hasOwn(config.projects, label);
    const external = externals.get(label);
    if (!isHere && !external) {
      skip("it is neither a project ID in projects nor an alias in external_projects");
      continue;
    }
    const projectId = isHere ? label : external!.projectId;
    const repositoryRoot = isHere ? root : external!.root;
    if (!isDirectory(repositoryRoot)) {
      skip(`${repositoryRoot} not found`);
      continue;
    }
    const declared = isHere
      ? config.projects[label]
      : readConfig(repositoryRoot)?.projects[projectId];
    if (!declared) {
      skip(`project ${projectId} is not in ${SHARED_CONFIG_RELATIVE_PATH} of ${repositoryRoot}`);
      continue;
    }
    // 別のリポジトリは宣言した場所を読める。同じリポジトリでは、統合ブランチを宣言していない
    // project に限り、今の作業ツリーにある文書を読む。
    const fallbackRoot =
      !isHere || textOf(declared.integration_branch) === undefined ? repositoryRoot : undefined;
    const tree = resolveProjectTree(repositoryRoot, projectId, declared, fallbackRoot);
    if (typeof tree === "string") {
      skip(tree);
      continue;
    }
    const repositoryKey = repositoryKeyOf(tree.treeRoot);
    const duplicate = projects.find(
      (project) => project.projectId === projectId && project.repositoryKey === repositoryKey,
    );
    if (duplicate) {
      skip(`it is the same project as "${duplicate.label}"`);
      continue;
    }
    if (isHere && realPath(tree.treeRoot) === realPath(root)) {
      ownProjects.push(label);
      addOwnProject(label);
      continue;
    }
    // 利用リポジトリに同じ名前のフォルダがあっても混ぜない。管理する project の古い写しは載せない。
    const name = toUrlName(label);
    const siteName = uniqueName([name, `${name}-managed`], (candidate) => {
      const siteDir = `${PROJECTS_SITE_DIR}/${candidate}`;
      const isOwnCopy = isHere && ownProjectDirs(label, declared).includes(siteDir);
      return usedSiteDirs.has(siteDir) || (!isOwnCopy && existsSync(path.join(root, siteDir)));
    });
    const siteDir = `${PROJECTS_SITE_DIR}/${siteName}`;
    usedSiteDirs.add(siteDir);
    const repository = path.basename(repositoryKey);
    addProject(
      {
        label,
        projectId,
        text: isHere
          ? label
          : label === projectId
            ? `${label}（${repository}）`
            : `${label}（${projectId}、${repository}）`,
        repositoryKey,
        treeRoot: tree.treeRoot,
        baseDir: tree.baseDir,
        siteDir,
        isMounted: true,
      },
      tree.config,
    );
  }

  const products = collectProducts(root, ownKey, projects, env, warn);
  const mounts: DocsMount[] = [
    ...projects
      .filter((project) => project.isMounted)
      .map((project): DocsMount => {
        const projectConfig = projectConfigs.get(project);
        const registerPath = textOf(projectConfig?.project_register_path);
        return {
          kind: "project",
          text: project.text,
          sourceDir: path.join(project.treeRoot, project.baseDir),
          siteDir: project.siteDir,
          executionDirs: executionDirsOf(projectConfig),
          renderIndexPage: (stagingRoot) =>
            renderProjectPage(stagingRoot, {
              id: project.label,
              projectDir: project.siteDir,
              registerDir: registerPath && path.join(project.siteDir, registerPath),
            }),
        };
      }),
    ...products
      .filter((product) => product.isMounted)
      .map((product): DocsMount => ({
        kind: "product",
        text: product.label,
        sourceDir: path.join(product.root, PRODUCT_DOCS_RELATIVE_DIR),
        siteDir: product.siteDir,
        executionDirs: [],
        renderIndexPage: () =>
          defaultIndexPage(product.users[0]?.name ?? product.name, product.label),
      })),
  ];
  const excluded = managedHere.filter((id) => !ownProjects.includes(id));
  return { ...common, ...exclude(excluded), projects, products, mounts };
}

// 各 project の repos と、project のリポジトリ自身が持つプロダクト文書を集める。同じリポジトリは、
// 別の作業ツリーでも 1 つにまとめ、先に出た project の場所を使う。
function collectProducts(
  root: string,
  ownKey: string,
  projects: readonly SiteProject[],
  env: NodeJS.ProcessEnv,
  warn: Warn,
): SiteProduct[] {
  const products = new Map<string, SiteProduct & { declaredLabel?: string }>();
  const hasOwnProduct = isDirectory(path.join(root, PRODUCT_DOCS_RELATIVE_DIR));
  if (hasOwnProduct) {
    products.set(ownKey, {
      name: "",
      label: path.basename(ownKey),
      root,
      repositoryKey: ownKey,
      siteDir: PRODUCT_DOCS_RELATIVE_DIR,
      isMounted: false,
      users: [],
    });
  }
  const warned = new Set<string>();
  const add = (repo: ProductRepo, project: SiteProject | undefined): void => {
    const key = repositoryKeyOf(repo.root);
    const existing = products.get(key);
    if (existing) {
      if (project && !existing.users.some((user) => user.project === project)) {
        existing.users.push({ project, name: repo.name });
      }
      existing.declaredLabel ??= repo.label;
      return;
    }
    if (!isContainedDirectory(repo.root, PRODUCT_DOCS_RELATIVE_DIR)) {
      const source = path.join(repo.root, PRODUCT_DOCS_RELATIVE_DIR);
      if (!warned.has(source)) warn(`skip product "${repo.name}": ${source} not found`);
      warned.add(source);
      return;
    }
    products.set(key, {
      name: repo.name,
      label: repo.name,
      declaredLabel: repo.label,
      root: repo.root,
      repositoryKey: key,
      siteDir: "",
      isMounted: true,
      users: project ? [{ project, name: repo.name }] : [],
    });
  };
  for (const project of projects) {
    const projectEnv = envForRepository(env, project.repositoryKey === ownKey);
    const repos = loadProductRepos(project.treeRoot, projectEnv, warn, {
      projectIds: [project.projectId],
      fromMainWorkingTree: true,
    });
    for (const repo of repos) add(repo, project);
    // 分けていないリポジトリでは、プロダクト文書が project と同じ作業ツリーの docs/ にある。
    if (isContainedDirectory(project.treeRoot, PRODUCT_DOCS_RELATIVE_DIR)) {
      add(
        { name: toUrlName(path.basename(project.repositoryKey)), root: project.treeRoot },
        project,
      );
    }
  }
  for (const repo of loadProductRepos(root, env, warn, { projectIds: [] })) add(repo, undefined);

  const usedNames = new Set<string>();
  const mounted = [...products.values()].filter((product) => product.isMounted);
  for (const product of products.values()) {
    const sameName = mounted.filter((other) => other.name === product.name);
    if (!product.isMounted) continue;
    const user = product.users[0]?.project;
    product.label =
      product.declaredLabel ??
      (sameName.length > 1 && user
        ? `${product.name}（${product.users.map(({ project }) => project.label).join("、")}）`
        : product.name);
  }
  for (const product of mounted) {
    const user = product.users[0]?.project;
    const siteName = uniqueName(
      [product.name, ...(user ? [`${product.name}-${toUrlName(user.label)}`] : [])],
      (name) => usedNames.has(name) || existsSync(path.join(root, PRODUCT_DOCS_RELATIVE_DIR, name)),
    );
    usedNames.add(siteName);
    product.name = siteName;
    product.siteDir = `${PRODUCT_DOCS_RELATIVE_DIR}/${siteName}`;
  }
  return [...products.values()].map(({ declaredLabel: _label, ...product }) => product);
}

// サイドバーと grade の要約で使う、取り込んだプロダクトの一覧。
export function toStagedProducts(
  docs: CoordinatorDocs,
  mountedFiles: ReadonlyMap<string, string[]>,
): StagedProductRepo[] {
  return docs.products
    .filter((product) => product.isMounted)
    .map((product) => ({
      name: product.name,
      label: product.label,
      root: product.root,
      docsRelativeDir: product.siteDir.slice("docs/".length),
      files: mountedFiles.get(product.siteDir) ?? [],
    }));
}

// 取り込んだ project の文書を、grade の要約の記録へ引くための対応。
export function toStagedProjects(docs: CoordinatorDocs): StagedProductRepo[] {
  return docs.projects
    .filter((project) => project.isMounted)
    .map((project) => ({
      name: project.label,
      root: project.treeRoot,
      docsRelativeDir: project.siteDir.slice("docs/".length),
      files: [],
      sourceRelativeDir: project.baseDir,
    }));
}

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";

// project の `repos` で宣言したプロダクトのリポジトリの docs/ja/product/ を、閲覧用ツリーの
// docs/ja/product/<リポジトリ名>/ へ取り込む（PJR-FZQA）。project を持たないサイト向けに、
// 環境変数 SPECDOJO_DOCS_PRODUCT_REPOS でも宣言できる（PJR-2TQS）。docs-site は specdojo CLI と別の
// package のため、設定の読み取りは CLI（src/shared/specdojo-config.ts・local-config.ts）の
// 規則のうち、取り込みに要る repos の name と path だけを写す。

export const SHARED_CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";
export const LOCAL_CONFIG_RELATIVE_PATH = ".specdojo/specdojo.local.config.json";
export const LOCAL_CONFIG_ENV = "SPECDOJO_LOCAL_CONFIG";
export const LOCAL_CONFIG_NONE = "none";

// 宣言したリポジトリの中で取り込む文書の置き場所と、閲覧用ツリーでの置き場所の親。
export const PRODUCT_DOCS_RELATIVE_DIR = "docs/ja/product";

const REPO_NAME_PATTERN = /^[a-z0-9-]+$/;
// CLI の PROJECT_REPO_WORKTREE_DIRNAME と同じ。複数リポジトリの exec の project 側 worktree の名前。
const PROJECT_REPO_WORKTREE_DIRNAME = "project";

// project を持たないサイト（docs.specdojo.org の specdojo-cli）で、project の repos を通さずに
// 取り込むプロダクトのリポジトリ（PJR-2TQS）。JSON のオブジェクトで、キーはリポジトリ名、値は
// path（workspace のルートからの相対か絶対）か { "path": ..., "label": ... }。
// 例: {"specdojo-lp":{"path":"../specdojo-lp","label":"lp"}}
export const PRODUCT_REPOS_ENV = "SPECDOJO_DOCS_PRODUCT_REPOS";
// workspace 自身の docs/<locale>/product/ の区画の見出しに付けるプロダクトの名前（例: "cli"）。
// 設定しなければ見出しは今までどおり「プロダクト」のまま。
export const OWN_PRODUCT_LABEL_ENV = "SPECDOJO_DOCS_PRODUCT_LABEL";

export type ProductRepo = {
  name: string;
  // 宣言したリポジトリのルート（絶対パス）。
  root: string;
  // サイドバーの区画の見出しに使う名前。無ければリポジトリ名。
  label?: string;
};

export type StagedProductRepo = ProductRepo & {
  // 閲覧用ツリーの docs ルートから見た取り込み先（例: "ja/product/shop"）。
  docsRelativeDir: string;
  // stagingRoot 相対のファイル一覧（例: "docs/ja/product/shop/010-x/a.md"）。
  files: string[];
  // root から見た取り込み元のフォルダ。無ければ docs/ja/product。
  sourceRelativeDir?: string;
};

export type Warn = (message: string) => void;

const defaultWarn: Warn = (message) => console.warn(`[product-repos] ${message}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(filePath: string, warn: Warn): unknown {
  if (!existsSync(filePath)) return undefined;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    warn(`skip ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

function readTextOrUndefined(filePath: string): string | undefined {
  try {
    return readFileSync(filePath, "utf8");
  } catch {
    return undefined;
  }
}

function gitdirOf(root: string): string | undefined {
  const dotGit = path.join(root, ".git");
  if (!existsSync(dotGit) || statSync(dotGit).isDirectory()) return undefined;
  const line = readTextOrUndefined(dotGit)
    ?.split(/\r?\n/)
    .find((candidate) => candidate.startsWith("gitdir:"));
  return line ? path.resolve(root, line.slice("gitdir:".length).trim()) : undefined;
}

// CLI の resolveLocalConfigFiles / resolveLocalConfigPath と同じ規則。
// linked worktree では SPECDOJO_LOCAL_CONFIG を最優先とし、無ければ主の作業ツリーのファイルの上に
// その worktree のファイルを重ねて読む。
export function resolveLocalConfigPaths(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const root = path.resolve(workspaceRoot);
  if (!gitdirOf(root)) return [path.join(root, LOCAL_CONFIG_RELATIVE_PATH)];
  const fromEnv = env[LOCAL_CONFIG_ENV]?.trim();
  if (fromEnv) {
    if (fromEnv === LOCAL_CONFIG_NONE) return [];
    const parts = fromEnv
      .split(path.delimiter)
      .map((part) => part.trim())
      .filter((part) => path.isAbsolute(part));
    if (parts.length > 0) return parts;
  }
  const mainPath = path.join(resolveMainWorkingTreeRoot(root), LOCAL_CONFIG_RELATIVE_PATH);
  const worktreePath = path.join(root, LOCAL_CONFIG_RELATIVE_PATH);
  return worktreePath === mainPath ? [mainPath] : [mainPath, worktreePath];
}

export function resolveLocalConfigPath(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const root = path.resolve(workspaceRoot);
  if (!gitdirOf(root)) return path.join(root, LOCAL_CONFIG_RELATIVE_PATH);
  const fromEnv = env[LOCAL_CONFIG_ENV]?.trim();
  if (fromEnv) {
    if (fromEnv === LOCAL_CONFIG_NONE) return LOCAL_CONFIG_NONE;
    const parts = fromEnv
      .split(path.delimiter)
      .map((part) => part.trim())
      .filter((part) => path.isAbsolute(part));
    if (parts.length > 0) return parts.at(-1)!;
  }
  const worktreePath = path.join(root, LOCAL_CONFIG_RELATIVE_PATH);
  if (existsSync(worktreePath)) return worktreePath;
  return path.join(resolveMainWorkingTreeRoot(root), LOCAL_CONFIG_RELATIVE_PATH);
}

// CLI の repositoryIdentityRoot と同じ規則。linked worktree なら、その worktree を持つ主の
// 作業ツリーのルートを返す。それ以外は与えたルートのまま返す。
export function resolveMainWorkingTreeRoot(workspaceRoot: string): string {
  const root = path.resolve(workspaceRoot);
  const gitdir = gitdirOf(root);
  if (!gitdir) return root;
  const normalized = gitdir.replaceAll("\\", "/");
  const markerIndex = normalized.lastIndexOf("/.git/worktrees/");
  return markerIndex >= 0 ? path.resolve(normalized.slice(0, markerIndex)) : root;
}

// CLI の resolveRepoRoot と同じ規則。複数リポジトリの exec の project 側 worktree
// （<task>/project/ が exec/<task> を checkout）では、隣の <task>/<name>/ を使う。
// fromMainWorkingTree では、CLI と同じく主の作業ツリーの位置からの相対とする。文書サイトの通常の
// 取り込みは、組み立てる作業ツリーの隣に取り出したリポジトリを使うため、その作業ツリーから引く。
function resolveRepoRoot(
  workspaceRoot: string,
  name: string,
  repoPath: string,
  fromMainWorkingTree: boolean,
): string {
  const root = path.resolve(workspaceRoot);
  if (path.basename(root) === PROJECT_REPO_WORKTREE_DIRNAME) {
    const gitdir = gitdirOf(root);
    const head = gitdir ? readTextOrUndefined(path.join(gitdir, "HEAD"))?.trim() : undefined;
    if (head === `ref: refs/heads/exec/${path.basename(path.dirname(root))}`) {
      return path.join(path.dirname(root), name);
    }
  }
  return path.resolve(fromMainWorkingTree ? resolveMainWorkingTreeRoot(root) : root, repoPath);
}

export type LoadProductReposOptions = {
  // 読む project の ID。省くと、設定にあるすべての project を読む。
  projectIds?: readonly string[];
  // repos の path を、主の作業ツリーの位置からの相対として引く。
  fromMainWorkingTree?: boolean;
};

type RepoEntry = { name: string; path: string };

function readRepoEntries(value: unknown): RepoEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) =>
    isRecord(entry) && typeof entry.name === "string" && typeof entry.path === "string"
      ? [{ name: entry.name, path: entry.path }]
      : [],
  );
}

// 共有の設定の各 project の repos に、ローカルの設定の同名の path 差し替えと追加を重ねる。
// project id 順に返す。
function readProjectRepoEntries(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv,
  warn: Warn,
): Array<{ projectId: string; entries: RepoEntry[] }> {
  const shared = readJson(path.join(workspaceRoot, SHARED_CONFIG_RELATIVE_PATH), warn);
  if (!isRecord(shared) || !isRecord(shared.projects)) return [];
  const localLayers = resolveLocalConfigPaths(workspaceRoot, env)
    .map((localPath) => readJson(localPath, warn))
    .map((local) => (isRecord(local) && isRecord(local.projects) ? local.projects : undefined))
    .filter((projects): projects is Record<string, unknown> => projects !== undefined);

  const result: Array<{ projectId: string; entries: RepoEntry[] }> = [];
  for (const projectId of Object.keys(shared.projects).sort()) {
    const project = shared.projects[projectId];
    if (!isRecord(project)) continue;
    const merged = readRepoEntries(project.repos);
    for (const localProjects of localLayers) {
      const localProject = localProjects[projectId];
      for (const override of readRepoEntries(isRecord(localProject) ? localProject.repos : [])) {
        const index = merged.findIndex((entry) => entry.name === override.name);
        if (index >= 0) merged[index] = override;
        else merged.push(override);
      }
    }
    result.push({ projectId, entries: merged });
  }
  return result;
}

// project id ごとに、その project が repos で宣言したリポジトリの名前を返す（PJR-56GF）。
// 同じ id が複数のリポジトリにある wikilink で、リンクを書いた文書の project のものを選ぶのに使う。
export function loadProjectRepoNames(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  warn: Warn = defaultWarn,
): Record<string, string[]> {
  return Object.fromEntries(
    readProjectRepoEntries(workspaceRoot, env, warn).map(({ projectId, entries }) => [
      projectId,
      entries.map((entry) => entry.name).filter((name) => REPO_NAME_PATTERN.test(name)),
    ]),
  );
}

type EnvRepoEntry = RepoEntry & { label?: string };

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

// SPECDOJO_DOCS_PRODUCT_REPOS を読む。形が壊れている場合は設定の誤りとして止める
// （SPECDOJO_DOCS_PRODUCT_LINKS と同じ扱い）。リポジトリが手元に無いことは止めない。
export function parseProductReposEnv(raw: string | undefined): EnvRepoEntry[] {
  if (!raw || raw.trim() === "") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `${PRODUCT_REPOS_ENV} must be a JSON object: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isRecord(parsed)) throw new Error(`${PRODUCT_REPOS_ENV} must be a JSON object`);
  return Object.entries(parsed).map(([name, value]) => {
    const repoPath = isRecord(value) ? asNonEmptyString(value.path) : asNonEmptyString(value);
    if (!repoPath) {
      throw new Error(
        `${PRODUCT_REPOS_ENV}.${name} must be a path or an object with a non-empty "path"`,
      );
    }
    const label = isRecord(value) ? asNonEmptyString(value.label) : undefined;
    return label ? { name, path: repoPath, label } : { name, path: repoPath };
  });
}

// 共有の設定の各 project の repos を読み、ローカルの設定の同名の path 差し替えと追加を反映する。
// 同じ名前を複数の project が宣言した場合は、project id 順で先に出た path を使う。
// SPECDOJO_DOCS_PRODUCT_REPOS で宣言したリポジトリは、project の repos の後に足す（PJR-2TQS）。
export function loadProductRepos(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  warn: Warn = defaultWarn,
  options: LoadProductReposOptions = {},
): ProductRepo[] {
  const { projectIds, fromMainWorkingTree = false } = options;
  const envEntries = parseProductReposEnv(env[PRODUCT_REPOS_ENV]);
  const repos = new Map<string, ProductRepo>();
  for (const { projectId, entries: merged } of readProjectRepoEntries(workspaceRoot, env, warn)) {
    if (projectIds && !projectIds.includes(projectId)) continue;
    for (const entry of merged) {
      if (!REPO_NAME_PATTERN.test(entry.name)) {
        warn(
          `skip repository "${entry.name}" of ${projectId}: name must match ${REPO_NAME_PATTERN}`,
        );
        continue;
      }
      const root = resolveRepoRoot(workspaceRoot, entry.name, entry.path, fromMainWorkingTree);
      const existing = repos.get(entry.name);
      if (existing) {
        if (existing.root !== root) {
          warn(
            `repository "${entry.name}" of ${projectId} is also declared as ${existing.root}; using it`,
          );
        }
        continue;
      }
      repos.set(entry.name, { name: entry.name, root });
    }
  }
  for (const entry of envEntries) {
    if (!REPO_NAME_PATTERN.test(entry.name)) {
      warn(
        `skip repository "${entry.name}" of ${PRODUCT_REPOS_ENV}: name must match ${REPO_NAME_PATTERN}`,
      );
      continue;
    }
    const root = path.resolve(workspaceRoot, entry.path);
    const existing = repos.get(entry.name);
    if (existing) {
      // project の repos の宣言を優先し、見出しだけを引き継ぐ。
      if (existing.root !== root) {
        warn(
          `repository "${entry.name}" of ${PRODUCT_REPOS_ENV} is also declared as ${existing.root}; using it`,
        );
      }
      if (entry.label && !existing.label) existing.label = entry.label;
      continue;
    }
    repos.set(entry.name, {
      name: entry.name,
      root,
      ...(entry.label ? { label: entry.label } : {}),
    });
  }
  return [...repos.values()];
}

// workspace 自身のプロダクトの名前（SPECDOJO_DOCS_PRODUCT_LABEL）。無ければ undefined。
export function resolveOwnProductLabel(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return asNonEmptyString(env[OWN_PRODUCT_LABEL_ENV]);
}

// 取り込まないファイル・フォルダの名前（一時のファイルやロックなどのドットで始まるものを含む）。
export function isSkippedProductEntry(name: string): boolean {
  return name.startsWith(".") || name === "node_modules";
}

function listFiles(root: string): string[] {
  const files: string[] = [];
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (isSkippedProductEntry(entry.name)) continue;
      const absolutePath = path.join(current, entry.name);
      if (entry.isDirectory()) visit(absolutePath);
      else if (entry.isFile()) files.push(path.relative(root, absolutePath));
    }
  };
  visit(root);
  return files.sort();
}

// 複製元と同じ大きさ・更新時刻のファイルは複製し直さない（kata-staging と同じ判定）。
export function copyIfChanged(source: string, destination: string): void {
  const sourceStat = statSync(source);
  try {
    const destinationStat = statSync(destination);
    if (
      destinationStat.size === sourceStat.size &&
      Math.abs(destinationStat.mtimeMs - sourceStat.mtimeMs) < 1
    ) {
      return;
    }
  } catch {
    // 無ければ複製する
  }
  mkdirSync(path.dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  utimesSync(destination, sourceStat.atime, sourceStat.mtime);
}

export function defaultIndexPage(repoName: string, label?: string): string {
  return `# ${productSectionText(label ?? repoName)}\n\nリポジトリ \`${repoName}\` の \`${PRODUCT_DOCS_RELATIVE_DIR}/\` から取り込んだ文書です。サイドバーから文書を選んでください。\n`;
}

export function writeIfChanged(destination: string, content: string): void {
  if (readTextOrUndefined(destination) === content) return;
  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, content, "utf8");
}

// 自動で用意したページを作り直す。previous は前に書いた内容で、起動時は undefined。今のファイルが previous と
// 違えば、同時に流した build などが閲覧用ツリーを組み直しているため、書き戻さない（統括の dev だけに出す
// project の名前が、build の結果に混ざるのを防ぐ）。
export function rewritePage(
  destination: string,
  content: string,
  previous: string | undefined,
): void {
  if (previous !== undefined && readTextOrUndefined(destination) !== previous) return;
  writeIfChanged(destination, content);
}

// 宣言したリポジトリの docs/ja/product/ を stagingRoot/docs/ja/product/<name>/ へ複製する。
// リポジトリや文書の置き場所が無い場合（CI で checkout していないなど）は警告して飛ばす。
// project のリポジトリ自身が docs/ja/product/<name>/ を持つ場合は、そちらを優先して飛ばす。
export function stageProductRepoDocs(
  workspaceRoot: string,
  stagingRoot: string,
  repos: readonly ProductRepo[],
  warn: Warn = defaultWarn,
): StagedProductRepo[] {
  const staged: StagedProductRepo[] = [];
  for (const repo of repos) {
    const source = path.join(repo.root, PRODUCT_DOCS_RELATIVE_DIR);
    if (!existsSync(repo.root)) {
      warn(`skip repository "${repo.name}": ${repo.root} not found`);
      continue;
    }
    if (!existsSync(source) || !statSync(source).isDirectory()) {
      warn(`skip repository "${repo.name}": ${source} not found`);
      continue;
    }
    const relativeDir = path.join(PRODUCT_DOCS_RELATIVE_DIR, repo.name);
    if (existsSync(path.join(workspaceRoot, relativeDir))) {
      warn(
        `skip repository "${repo.name}": ${relativeDir} already exists in the project repository`,
      );
      continue;
    }
    const sourceFiles = listFiles(source);
    const files = sourceFiles.map((file) => {
      const relativePath = path.join(relativeDir, file);
      copyIfChanged(path.join(source, file), path.join(stagingRoot, relativePath));
      return relativePath;
    });
    // 節の入口（/ja/product/<name>/）を 404 にしないよう、index.md が無ければ入口のページを置く。
    if (!sourceFiles.includes("index.md")) {
      const indexPath = path.join(relativeDir, "index.md");
      writeIfChanged(path.join(stagingRoot, indexPath), defaultIndexPage(repo.name, repo.label));
      files.push(indexPath);
    }
    staged.push({
      ...repo,
      docsRelativeDir: path.posix.join("ja", "product", repo.name),
      files,
    });
  }
  return staged;
}

// Markdown の frontmatter から doc id（specdojo.id、なければトップレベルの id）を読む。
export function readMarkdownDocId(content: string): string | undefined {
  const block = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (!block) return undefined;
  const unquote = (value: string): string => value.replace(/^["']|["']$/g, "").trim();
  const namespaced = block.match(/^specdojo:\s*\r?\n((?:[ \t]+.*(?:\r?\n|$))+)/m)?.[1];
  const nestedId = namespaced?.match(/^[ \t]+id:\s*(.+?)\s*$/m)?.[1];
  if (nestedId) return unquote(nestedId) || undefined;
  const topId = block.match(/^id:\s*(.+?)\s*$/m)?.[1];
  return topId ? unquote(topId) || undefined : undefined;
}

const DOC_ID_PATTERN = /^[a-z][a-z0-9:_-]+$/;

// 取り込んだ文書の doc id を、閲覧用ツリーのパス（"docs/ja/product/<name>/..."）へ引く表を作る。
// - Markdown の frontmatter の id を使う。YAML はページにならないため、yaml-pages が生成した
//   表示用ページ（generated/<name>.md、同じ id を持つ）を取り込んだ場合だけ引ける。
// - 宣言どおりの id に加え、`:` を含まない id には `<リポジトリ名>:<id>` の別名も付ける。
// - project の doc index（reserved）にある id は project 側を優先し、取り込んだ側を警告して捨てる。
// - 修飾しない id が 2 つ以上のリポジトリにある場合は曖昧として引かない（`<リポジトリ名>:<id>` だけ
//   引ける）。CLI の resolveDocIdAcrossRepos（src/shared/repo-ref.ts）と同じ規則。
export function collectProductDocIndex(
  stagingRoot: string,
  stagedRepos: readonly StagedProductRepo[],
  reserved: ReadonlySet<string> = new Set(),
  warn: Warn = defaultWarn,
  readId: (file: string) => string | undefined = (file) =>
    readMarkdownDocId(readTextOrUndefined(path.join(stagingRoot, file)) ?? ""),
): Record<string, string> {
  const entries: Record<string, string> = {};
  const owners = new Map<string, string>();
  const ambiguous = new Set<string>();
  const add = (id: string, entry: string, repoName: string): void => {
    if (!DOC_ID_PATTERN.test(id) || ambiguous.has(id)) return;
    if (reserved.has(id)) {
      warn(`doc id "${id}" of ${entry} is already in the project doc index; keeping the project's`);
      return;
    }
    const existing = entries[id];
    if (existing) {
      const owner = owners.get(id);
      if (owner !== undefined && owner !== repoName) {
        const repoNames = [owner, repoName].sort().join(", ");
        warn(
          `doc id "${id}" is ambiguous: found in repositories ${repoNames}; ` +
            `write "<repo>:${id}" to choose one`,
        );
        delete entries[id];
        ambiguous.add(id);
        return;
      }
      warn(`doc id "${id}" of ${entry} duplicates ${existing}; keeping the first`);
      return;
    }
    entries[id] = entry;
    owners.set(id, repoName);
  };
  for (const repo of stagedRepos) {
    const files = repo.files.map((file) => file.split(path.sep).join("/")).sort();
    for (const file of files.filter((candidate) => candidate.endsWith(".md"))) {
      const id = readId(file);
      if (!id) continue;
      add(id, file, repo.name);
      if (!id.includes(":")) add(`${repo.name}:${id}`, file, repo.name);
    }
  }
  return entries;
}

// サイドバーの項目（vitepress-sidebar の出力と同じ形）。
export type ProductSidebarItem = {
  text?: string;
  link?: string;
  items?: ProductSidebarItem[];
  collapsed?: boolean;
};

export const PRODUCT_REPO_SECTION_PREFIX = "プロダクト";

// プロダクトごとの区画の見出し（例: 「プロダクト: cli」）。
export function productSectionText(label: string): string {
  return `${PRODUCT_REPO_SECTION_PREFIX}: ${label}`;
}

function firstLinkOf(item: ProductSidebarItem): string | undefined {
  if (item.link) return item.link;
  for (const child of item.items ?? []) {
    const link = firstLinkOf(child);
    if (link) return link;
  }
  return undefined;
}

// workspace 自身の docs/<locale>/product/ の区画（サイドバーの最上位で、最初のリンクが
// /<locale>/product/ の下にある項目）の見出しを「プロダクト: <label>」にする（PJR-2TQS）。
// label が無ければ何も変えない。取り込んだリポジトリの区画は別に作るため、ここには来ない。
export function labelOwnProductSection<T extends ProductSidebarItem>(
  items: readonly T[],
  locale: string,
  label: string | undefined,
): T[] {
  if (!label) return [...items];
  const prefix = `/${locale}/product/`;
  return items.map((item) =>
    firstLinkOf(item)?.startsWith(prefix) ? { ...item, text: productSectionText(label) } : item,
  );
}

// vitepress-sidebar を scanStartPath=ja/product/<name> で走査すると、リンクが走査起点からの
// 相対（"010-x/a"）になる。公開 URL（"/ja/product/<name>/010-x/a"）へ付け替え、入口の index は
// 節の見出しのリンクにするため一覧から外して、リポジトリごとの節へ包む。見出しは label が
// あればそれを、無ければリポジトリ名を使う。
export function buildProductRepoSidebarSection(
  repo: Pick<StagedProductRepo, "name" | "docsRelativeDir" | "label">,
  scanned: readonly ProductSidebarItem[],
): ProductSidebarItem {
  const text = productSectionText(repo.label ?? repo.name);
  return buildScannedSidebarSection(text, repo.docsRelativeDir, scanned);
}

// 走査の結果を、docsRelativeDir（"ja/product/shop" など）の節 1 つにまとめる。
export function buildScannedSidebarSection(
  text: string,
  docsRelativeDir: string,
  scanned: readonly ProductSidebarItem[],
): ProductSidebarItem {
  const base = `/${docsRelativeDir}/`;
  const rewrite = (items: readonly ProductSidebarItem[]): ProductSidebarItem[] =>
    items.flatMap((item) => {
      const relativeLink = item.link?.replace(/^\.?\/+/, "");
      if (relativeLink !== undefined && /^index$/i.test(relativeLink)) return [];
      const next: ProductSidebarItem = { ...item };
      if (relativeLink !== undefined && !/^[a-z]+:/i.test(relativeLink)) {
        next.link = base + relativeLink;
      }
      if (next.items) next.items = rewrite(next.items);
      return [next];
    });
  return {
    text,
    link: base,
    collapsed: false,
    items: rewrite(scanned),
  };
}

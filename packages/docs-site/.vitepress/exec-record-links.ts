import { posix as path } from "node:path";
import { isExecPlanLink, isExecResultLink } from "./exec-record-paths.js";
import { ownValue } from "./own-value.js";
import { isTrashedSitePath } from "./trash-paths.js";

export type GitHubSource = {
  repositoryUrl: string;
  branch: string;
  // project ごとのブランチ（project id → branch）。project の文書を別のブランチから重ねて
  // 組み立てたサイト（PJR-56GF）で、docs/<locale>/projects/<id>/ の正本をそのブランチへ向ける。
  projectBranches?: Readonly<Record<string, string>>;
};

export const DEFAULT_GITHUB_SOURCE: GitHubSource = {
  repositoryUrl: "https://github.com/specdojo/specdojo-cli",
  branch: "main",
};

// サイトから除外した文書の正本の置き場を環境変数から決める。未設定なら docs.specdojo.org の値。
// - SPECDOJO_DOCS_SOURCE_REPOSITORY_URL: リポジトリの URL（https://github.com/<owner>/<repo>）
// - SPECDOJO_DOCS_SOURCE_BRANCH: 既定のブランチ
// - SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES: project id → branch の JSON
export function resolveGitHubSource(env: NodeJS.ProcessEnv = process.env): GitHubSource {
  const repositoryUrl = env.SPECDOJO_DOCS_SOURCE_REPOSITORY_URL?.trim();
  if (repositoryUrl && !/^https?:\/\//.test(repositoryUrl)) {
    throw new Error(
      `SPECDOJO_DOCS_SOURCE_REPOSITORY_URL must start with http:// or https://: ${repositoryUrl}`,
    );
  }
  const branch = env.SPECDOJO_DOCS_SOURCE_BRANCH?.trim();
  const rawProjectBranches = env.SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES?.trim();
  let projectBranches: Record<string, string> | undefined;
  if (rawProjectBranches) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawProjectBranches);
    } catch {
      parsed = undefined;
    }
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      !Object.values(parsed).every((value) => typeof value === "string" && value.trim() !== "")
    ) {
      throw new Error(
        "SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES must be a JSON object of project id to branch",
      );
    }
    projectBranches = parsed as Record<string, string>;
  }
  return {
    repositoryUrl: repositoryUrl || DEFAULT_GITHUB_SOURCE.repositoryUrl,
    branch: branch || DEFAULT_GITHUB_SOURCE.branch,
    ...(projectBranches ? { projectBranches } : {}),
  };
}

type WikilinkTarget = {
  displayText: string;
  href: string;
};

function stripEntryLineSuffix(entry: string): string {
  const colonIndex = entry.lastIndexOf(":");
  const hasLine = colonIndex > 0 && /^\d+$/.test(entry.slice(colonIndex + 1));
  return hasLine ? entry.slice(0, colonIndex) : entry;
}

function isExecPlanOrResultPath(repositoryPath: string): boolean {
  return (
    repositoryPath.endsWith(".md") &&
    (isExecPlanLink(repositoryPath) || isExecResultLink(repositoryPath))
  );
}

// サイトに出さない文書（plan / result と trash/ の旧文書）は GitHub のファイル表示へ付け替える。
function isSourceOnlyPath(repositoryPath: string): boolean {
  return isExecPlanOrResultPath(repositoryPath) || isTrashedSitePath(repositoryPath);
}

function githubBlobUrl(repositoryPath: string, source: GitHubSource): string {
  const repositoryUrl = source.repositoryUrl.replace(/\/+$/, "");
  const projectId = repositoryPath.match(/^docs\/[^/]+\/projects\/([^/]+)\//)?.[1];
  const branch = (projectId && source.projectBranches?.[projectId]) || source.branch;
  return `${repositoryUrl}/blob/${branch}/${repositoryPath}`;
}

function toRepositoryPath(currentRelPath: string, hrefPath: string): string | undefined {
  const normalizedCurrentPath = currentRelPath.replace(/\\/g, "/");
  const normalizedHrefPath = hrefPath.replace(/\\/g, "/");
  const sitePath = normalizedHrefPath.startsWith("/")
    ? path.normalize(normalizedHrefPath.slice(1))
    : path.normalize(path.join(path.dirname(normalizedCurrentPath), normalizedHrefPath));

  if (sitePath === ".." || sitePath.startsWith("../")) return undefined;
  return sitePath.startsWith("docs/") ? sitePath : `docs/${sitePath}`;
}

export function rewriteExecRecordMarkdownHref(
  href: string,
  currentRelPath: string,
  source: GitHubSource,
): string {
  if (
    href === "" ||
    href.startsWith("#") ||
    href.startsWith("//") ||
    /^[a-z][a-z+.-]*:/i.test(href)
  ) {
    return href;
  }

  const match = href.match(/^([^?#]*)([?#].*)?$/);
  if (!match || match[1] === "") return href;

  const repositoryPath = toRepositoryPath(currentRelPath, match[1]);
  if (!repositoryPath || !isSourceOnlyPath(repositoryPath)) return href;

  return `${githubBlobUrl(repositoryPath, source)}${match[2] ?? ""}`;
}

export function resolveExecRecordWikilink(
  inner: string,
  docIndex: Readonly<Record<string, string>>,
  source: GitHubSource,
): WikilinkTarget | undefined {
  const pipeIndex = inner.indexOf("|");
  const id = pipeIndex === -1 ? inner : inner.slice(0, pipeIndex);
  const displayText = pipeIndex === -1 ? id : inner.slice(pipeIndex + 1);
  if (!/^[a-z][a-z0-9:_-]+$/.test(id)) return undefined;

  const entry = ownValue(docIndex, id);
  if (!entry) return undefined;
  const repositoryPath = stripEntryLineSuffix(entry).replace(/\\/g, "/").replace(/^\.\//, "");
  if (!isSourceOnlyPath(repositoryPath)) return undefined;

  return {
    displayText,
    href: githubBlobUrl(repositoryPath, source),
  };
}

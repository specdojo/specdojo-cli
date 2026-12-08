import { posix as path } from "node:path";
import { isExecPlanLink, isExecResultLink } from "./exec-record-paths.js";
import { isTrashedSitePath } from "./trash-paths.js";

export type GitHubSource = {
  repositoryUrl: string;
  branch: string;
};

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
  return `${repositoryUrl}/blob/${source.branch}/${repositoryPath}`;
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

  const entry = docIndex[id];
  if (!entry) return undefined;
  const repositoryPath = stripEntryLineSuffix(entry).replace(/\\/g, "/").replace(/^\.\//, "");
  if (!isSourceOnlyPath(repositoryPath)) return undefined;

  return {
    displayText,
    href: githubBlobUrl(repositoryPath, source),
  };
}

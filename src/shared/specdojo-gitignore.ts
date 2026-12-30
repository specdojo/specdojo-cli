import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, posix } from "node:path";
import {
  DEFAULT_SCAFFOLD_LOCALE,
  sharedTranslator,
  type SharedTranslator,
} from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import { VALIDATION_METRICS_FILE } from "./run-records.js";

/**
 * Repository layout of one project, resolved from the config (base_path already applied).
 * Paths are repo-root relative. `projectPaths` lists every configured project document path;
 * `executionPath` is where exec run keeps its runtime lock directory.
 */
export type ProjectGitignoreLayout = {
  basePath?: string;
  projectPaths: string[];
  executionPath: string;
};

export type GitignoreMergeResult = {
  content: string;
  added: string[];
  skipped: string[];
};

export type EnsureGitignoreResult = GitignoreMergeResult & {
  gitignorePath: string;
  created: boolean;
  written: boolean;
};

export const NODE_MODULES_PATTERN = "node_modules/";

// 秘密情報と、agent の手元だけの設定。OS・エディタのファイルは利用者ごとに違うため含めない。`*.log` は
// 利用者の成果物に一致し得るため、実行の記録の置き場に限って足す（RUN_LOG_PATTERNS）。agent の手元の
// 設定は、公式の文書が commit しないとしているもの（Claude Code・GitHub Copilot CLI）だけにする。
export const LOCAL_SECRET_GITIGNORE_PATTERNS = [
  ".env",
  ".env.*",
  "!.env.example",
  ".claude/settings.local.json",
  ".github/copilot/settings.local.json",
] as const;

// run と trial のログと計測（run-records.ts の isRunLogPath）。手元にだけ残し、commit しない。
const RUN_LOG_PATTERNS = ["runs", "exec/trials"].flatMap((directory) => [
  `${directory}/**/*.log`,
  `${directory}/**/${VALIDATION_METRICS_FILE}`,
]);

// 既定の除外。生成物の行は docs/ 配下の配置をすべて覆う。
// README の導入手順は npm install の直後に config init を実行するため、依存の node_modules/ も含める。
export const DEFAULT_GITIGNORE_PATTERNS = [
  NODE_MODULES_PATTERN,
  ".specdojo/doc-index.json",
  ".specdojo/specdojo.local.config.json",
  "docs/**/generated/*",
  "!docs/**/generated/.gitkeep",
  "docs/**/execution/exec/.locks/",
  "docs/**/execution/watch/",
  "docs/**/execution/runs/job/",
  "docs/**/execution/routines/failures/",
  ...RUN_LOG_PATTERNS.map((pattern) => `docs/**/execution/${pattern}`),
  "docs/**/execution/reports/watch-scan/",
  "docs/**/execution/reports/night-orchestrator/",
  "docs/**/execution/reports/trace-stale/",
  "/.vitepress/dist/",
  "/.vitepress/cache/",
  "/.vitepress/mermaid/",
  "/.vitepress/d2/",
  "/.vitepress/kata-staging/",
  ...LOCAL_SECRET_GITIGNORE_PATTERNS,
] as const;

// repo-root 相対の posix パスへ正規化する。リポジトリ外（絶対パス・`..`）や root 自身は
// 除外対象にできないため undefined を返す。
function normalizeRepoPath(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || isAbsolute(trimmed)) return undefined;
  const normalized = posix.normalize(trimmed.replace(/\\/g, "/")).replace(/\/+$/, "");
  if (normalized === "" || normalized === "." || normalized.startsWith("..")) return undefined;
  return normalized;
}

function isUnderDocs(path: string): boolean {
  return path === "docs" || path.startsWith("docs/");
}

function generatedPatternsFor(root: string): string[] {
  return [`${root}/**/generated/*`, `!${root}/**/generated/.gitkeep`];
}

/**
 * Derive the .gitignore lines that keep specdojo build outputs untracked for the given layouts.
 * Layouts under docs/ are covered by the defaults; other layouts add patterns derived from
 * base_path, or from each configured path when base_path is absent.
 */
export function gitignorePatternsForLayouts(layouts: ProjectGitignoreLayout[]): string[] {
  const patterns: string[] = [...DEFAULT_GITIGNORE_PATTERNS];
  const push = (line: string): void => {
    if (!patterns.includes(line)) patterns.push(line);
  };

  for (const layout of layouts) {
    const base = normalizeRepoPath(layout.basePath);
    const roots = base
      ? [base]
      : layout.projectPaths.flatMap((path) => normalizeRepoPath(path) ?? []);
    for (const root of roots) {
      if (isUnderDocs(root)) continue;
      generatedPatternsFor(root).forEach(push);
    }

    const executionPath = normalizeRepoPath(layout.executionPath);
    if (!executionPath) continue;
    const coveredByDefault =
      isUnderDocs(executionPath) && posix.basename(executionPath) === "execution";
    if (!coveredByDefault) {
      push(`${executionPath}/exec/.locks/`);
      push(`${executionPath}/watch/`);
      push(`${executionPath}/runs/job/`);
      push(`${executionPath}/routines/failures/`);
      for (const pattern of RUN_LOG_PATTERNS) push(`${executionPath}/${pattern}`);
      push(`${executionPath}/reports/watch-scan/`);
      push(`${executionPath}/reports/night-orchestrator/`);
      push(`${executionPath}/reports/trace-stale/`);
    }
  }
  return patterns;
}

// 既存の .gitignore にあれば、その pattern を足さなくてよい同じ意味の行。
const EQUIVALENT_LINES: Record<string, readonly string[]> = {
  [NODE_MODULES_PATTERN]: [
    "node_modules",
    "/node_modules",
    "/node_modules/",
    "**/node_modules",
    "**/node_modules/",
  ],
  ".env": ["**/.env"],
  ".env.*": ["**/.env.*"],
  "!.env.example": ["!**/.env.example"],
  ".claude/settings.local.json": ["/.claude/settings.local.json"],
  ".github/copilot/settings.local.json": ["/.github/copilot/settings.local.json"],
};

function isAlreadyPresent(present: Set<string>, pattern: string): boolean {
  if (present.has(pattern)) return true;
  return (EQUIVALENT_LINES[pattern] ?? []).some((line) => present.has(line));
}

/**
 * Add the missing patterns to existing .gitignore content. Existing lines are never removed or
 * reordered, and the file's line ending (LF / CRLF) is preserved. Secret and local-setting
 * patterns go before the existing lines and the others after them: git lets the later line win,
 * so the user's rules (such as `!.env` or `.env*`) keep their effect.
 */
export function mergeGitignore(
  existing: string,
  patterns: string[],
  locale?: OutputLocale,
): GitignoreMergeResult {
  const present = new Set(existing.split(/\r?\n/).map((line) => line.trim()));
  const added: string[] = [];
  const skipped: string[] = [];
  for (const pattern of patterns) {
    if (isAlreadyPresent(present, pattern) || added.includes(pattern)) {
      if (!skipped.includes(pattern)) skipped.push(pattern);
      continue;
    }
    added.push(pattern);
  }
  if (added.length === 0) return { content: existing, added, skipped };

  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  const t = sharedTranslator(locale);
  const block = (header: string, lines: string[]): string =>
    [`# ${header}`, ...lines].join(eol) + eol;
  const isSecret = (line: string): boolean =>
    (LOCAL_SECRET_GITIGNORE_PATTERNS as readonly string[]).includes(line);
  const leading = added.filter(isSecret);
  const trailing = added.filter((line) => !isSecret(line));

  // BOM は先頭に無いと最初の行の一部になるため、前に足すときも先頭に残す。
  const bom = existing.startsWith("\uFEFF") ? "\uFEFF" : "";
  let content = existing.slice(bom.length);
  if (leading.length > 0) {
    const head = block(t("gitignore.secretHeader"), leading);
    content = content.length > 0 ? head + eol + content : head;
  }
  if (trailing.length > 0) {
    if (content.length > 0 && !content.endsWith("\n")) content += eol;
    if (content.length > 0) content += eol;
    content += block(t("gitignore.header"), trailing);
  }
  return { content: bom + content, added, skipped };
}

/** Read `<repoRoot>/.gitignore`, add the missing patterns and write it back unless dryRun. */
export function ensureGitignore(
  repoRoot: string,
  patterns: string[],
  options: { dryRun: boolean; locale?: OutputLocale },
): EnsureGitignoreResult {
  const gitignorePath = join(repoRoot, ".gitignore");
  const created = !existsSync(gitignorePath);
  const existing = created ? "" : readFileSync(gitignorePath, "utf8");
  const merged = mergeGitignore(existing, patterns, options.locale);
  const shouldWrite = !options.dryRun && merged.added.length > 0;
  if (shouldWrite) writeFileSync(gitignorePath, merged.content, "utf8");
  return { ...merged, gitignorePath, created, written: shouldWrite };
}

/**
 * UNTRACK_IGNORED_COMMAND が追跡から外すファイルの一覧。`generated/` など specdojo の行は、利用者が
 * 管理しているファイルにも一致することがあるため、外す前に見てもらう。
 */
export const LIST_IGNORED_TRACKED_COMMAND = "git ls-files -ci --exclude-standard";

export const UNTRACK_IGNORED_COMMAND =
  "git ls-files -ci --exclude-standard -z | xargs -0 -r git rm -r --cached --quiet";

/** Human-readable report of an ensureGitignore run, including the untrack guidance. */
export function formatGitignoreReport(
  result: EnsureGitignoreResult,
  dryRun: boolean,
  locale: OutputLocale = DEFAULT_SCAFFOLD_LOCALE,
): string {
  const t = sharedTranslator(locale);
  const lines =
    result.added.length === 0
      ? [t("gitignore.complete", { path: result.gitignorePath })]
      : ignoreFileChangeLines(t, result.gitignorePath, result, dryRun);
  for (const line of result.skipped) lines.push(`  ${t("ignoreFile.present", { line })}`);
  if (result.added.length > 0) {
    lines.push(
      t("gitignore.reviewTracked"),
      `  ${LIST_IGNORED_TRACKED_COMMAND}`,
      t("gitignore.untrack"),
      `  ${UNTRACK_IGNORED_COMMAND}`,
    );
  }
  return lines.join("\n") + "\n";
}

/** `.gitignore` と `.gitattributes` に共通の、ファイルと足した行の報告。 */
export function ignoreFileChangeLines(
  t: SharedTranslator,
  path: string,
  result: { created: boolean; added: string[] },
  dryRun: boolean,
): string[] {
  const file = result.created
    ? t(dryRun ? "ignoreFile.wouldCreate" : "ignoreFile.created", { path })
    : t(dryRun ? "ignoreFile.wouldUpdate" : "ignoreFile.updated", { path });
  return [
    file,
    ...result.added.map(
      (line) => `  ${t(dryRun ? "ignoreFile.wouldAdd" : "ignoreFile.added", { line })}`,
    ),
  ];
}

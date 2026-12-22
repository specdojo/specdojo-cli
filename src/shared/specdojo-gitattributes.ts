import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

// Windows の checkout（`core.autocrlf=true` が Git for Windows の既定）で CRLF になると、
// 中身のハッシュ・Markdown の検査・shell の段がずれる。作業ツリーの改行を LF にそろえ、
// cmd.exe と PowerShell が読むスクリプトだけ CRLF にする。

export const DEFAULT_GITATTRIBUTES_LINES = [
  "* text=auto eol=lf",
  "*.cmd text eol=crlf",
  "*.bat text eol=crlf",
  "*.ps1 text eol=crlf",
] as const;

export type EnsureGitattributesResult = {
  gitattributesPath: string;
  created: boolean;
  written: boolean;
  added: string[];
  skipped: string[];
  content: string;
};

function patternOf(line: string): string | undefined {
  const trimmed = line.trim();
  if (trimmed === "" || trimmed.startsWith("#")) return undefined;
  return trimmed.split(/\s+/)[0];
}

/**
 * Append the missing default lines. A pattern that already has a rule keeps the user's rule,
 * so an existing `* text=auto` (or `* -text`) is never overridden. The file's line ending is kept.
 */
export function mergeGitattributes(
  existing: string,
  locale?: OutputLocale,
): {
  content: string;
  added: string[];
  skipped: string[];
} {
  const presentPatterns = new Set(existing.split(/\r?\n/).flatMap((line) => patternOf(line) ?? []));
  const added: string[] = [];
  const skipped: string[] = [];
  for (const line of DEFAULT_GITATTRIBUTES_LINES) {
    const pattern = patternOf(line);
    if (pattern !== undefined && presentPatterns.has(pattern)) skipped.push(line);
    else added.push(line);
  }
  if (added.length === 0) return { content: existing, added, skipped };

  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  let content = existing;
  if (content.length > 0 && !content.endsWith("\n")) content += eol;
  if (content.length > 0) content += eol;
  content += [`# ${sharedTranslator(locale)("gitattributes.header")}`, ...added].join(eol) + eol;
  return { content, added, skipped };
}

/** Read `<repoRoot>/.gitattributes`, append the missing lines and write it back unless dryRun. */
export function ensureGitattributes(
  repoRoot: string,
  options: { dryRun: boolean; locale?: OutputLocale },
): EnsureGitattributesResult {
  const gitattributesPath = join(repoRoot, ".gitattributes");
  const created = !existsSync(gitattributesPath);
  const existing = created ? "" : readFileSync(gitattributesPath, "utf8");
  const merged = mergeGitattributes(existing, options.locale);
  const written = !options.dryRun && merged.added.length > 0;
  if (written) writeFileSync(gitattributesPath, merged.content, "utf8");
  return { ...merged, gitattributesPath, created, written };
}

/** Human-readable report of an ensureGitattributes run. */
export function formatGitattributesReport(
  result: EnsureGitattributesResult,
  dryRun: boolean,
): string {
  if (result.added.length === 0) {
    return `.gitattributes already sets the line endings: ${result.gitattributesPath}\n`;
  }
  const action = result.created ? (dryRun ? "Would create" : "Created") : "Updated";
  const lines = [`${dryRun ? `${action} (dry-run)` : action}: ${result.gitattributesPath}`];
  for (const line of result.added) lines.push(`  ${dryRun ? "Would add" : "Added"}: ${line}`);
  for (const line of result.skipped) lines.push(`  Skipped (pattern already set): ${line}`);
  if (!result.created) {
    lines.push(
      "If files were checked out with CRLF, renormalize them once and commit:",
      "  git add --renormalize .",
    );
  }
  return lines.join("\n") + "\n";
}

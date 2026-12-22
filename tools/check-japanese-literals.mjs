// src/ に残る日本語の文字列を数え、文の表へ移し終えたフォルダに戻っていれば失敗する（PJR-W0V1）。
// 進め方は CONTRIBUTING.md の「CLI が作る文を言語ごとの表へ移す」を参照する。
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const MODULE_PATH = fileURLToPath(import.meta.url);
const DEFAULT_REPOSITORY_ROOT = path.resolve(path.dirname(MODULE_PATH), "..");

// 文の表へ移し終えたパス（フォルダかファイル）。移し終えるたびに 1 行足す。
export const MIGRATED_PATHS = [
  "src/agent",
  "src/build",
  "src/catalog",
  "src/coordinator",
  "src/dashboard",
  "src/deliverable",
  "src/devcontainer",
  "src/docs",
  "src/doctor",
  "src/exec",
  "src/git",
  "src/grade",
  "src/init",
  "src/job",
  "src/kata",
  "src/notice",
  "src/orchestrator",
  "src/project",
  "src/register",
  "src/review",
  "src/routine",
  "src/schedule",
  "src/specdojo.ts",
  "src/test-docs",
  "src/trace",
  "src/update",
  "src/watch",
];

// 対象から外すパスと理由。agent への指示の文は英語化の対象外（PJR-BRCG）で、
// ファイルやフォルダがまるごと指示の文ならここへ書く。一部だけなら、その文か、それを含む宣言の
// 直前のコメントに `i18n-exempt: <理由>` と書く。
export const EXEMPT_PATHS = [
  {
    path: "src/catalog/plan-prompt.ts",
    reason: "`catalog plan prompt` が出す、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/plans-core.ts",
    reason: "exec plan の本文に入る、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/plans-generation.ts",
    reason: "exec plan の本文に入る、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/plans-kata-findings.ts",
    reason: "exec plan の本文に入る、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/plans-planning.ts",
    reason: "exec plan の本文に入る、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/plans-storage.ts",
    reason: "exec plan の本文に入る、agent への指示の文だけのファイル。",
  },
  {
    path: "src/exec/run/resume-notes.ts",
    reason: "再開する agent に渡す plan への付け足しの文だけのファイル。",
  },
];

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const EXEMPT_COMMENT_RE = /i18n-exempt:\s*\S/u;
const MESSAGE_TABLE_RE = /\/messages\/ja\.ts$/u;

function isUnder(filePath, parent) {
  return filePath === parent || filePath.startsWith(`${parent}/`);
}

function literalText(node) {
  if (ts.isStringLiteralLike(node) || ts.isRegularExpressionLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join("");
  }
  return undefined;
}

function hasExemptComment(node, sourceText) {
  const ranges = ts.getLeadingCommentRanges(sourceText, node.getFullStart()) ?? [];
  return ranges.some((range) => EXEMPT_COMMENT_RE.test(sourceText.slice(range.pos, range.end)));
}

/** 日本語を含む文字列・テンプレート・正規表現。コメントは数えない。 */
export function findJapaneseLiterals(sourceText, filePath) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const literals = [];

  function visit(node) {
    if (node !== sourceFile && hasExemptComment(node, sourceText)) return;
    const text = literalText(node);
    if (text !== undefined && JAPANESE_RE.test(text)) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      literals.push({ filePath, line: line + 1, text });
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return literals;
}

function listTypeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return listTypeScriptFiles(entryPath);
      return entry.isFile() && entry.name.endsWith(".ts") ? [entryPath] : [];
    })
    .sort();
}

/** 日本語の表と対象外のパスを除いた、src/ の日本語の文字列。 */
export function collectJapaneseLiterals(options = {}) {
  const repositoryRoot = path.resolve(options.repositoryRoot ?? DEFAULT_REPOSITORY_ROOT);
  const exemptPaths = options.exemptPaths ?? EXEMPT_PATHS;
  return listTypeScriptFiles(path.join(repositoryRoot, "src")).flatMap((file) => {
    const filePath = path.relative(repositoryRoot, file).replaceAll("\\", "/");
    if (MESSAGE_TABLE_RE.test(filePath)) return [];
    if (exemptPaths.some((entry) => isUnder(filePath, entry.path))) return [];
    return findJapaneseLiterals(readFileSync(file, "utf8"), filePath);
  });
}

export function findReturnedLiterals(literals, migratedPaths = MIGRATED_PATHS) {
  return literals.filter((literal) =>
    migratedPaths.some((migrated) => isUnder(literal.filePath, migrated)),
  );
}

/** `src/` の直下のフォルダ（またはファイル）ごとの件数。件数の多い順。 */
export function countByDirectory(literals) {
  const counts = new Map();
  for (const { filePath } of literals) {
    const directory = filePath.split("/").slice(0, 2).join("/");
    counts.set(directory, (counts.get(directory) ?? 0) + 1);
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

function main() {
  const literals = collectJapaneseLiterals();
  for (const [directory, count] of countByDirectory(literals)) {
    console.log(`${String(count).padStart(5)}  ${directory}`);
  }
  console.log(`${String(literals.length).padStart(5)}  total (not in message tables)`);

  const returned = findReturnedLiterals(literals);
  if (returned.length === 0) {
    console.log(`No Japanese literals in migrated paths: ${MIGRATED_PATHS.join(", ")}`);
    return;
  }
  for (const { filePath, line, text } of returned) {
    console.error(
      `${filePath}:${line}: Japanese literal in a migrated path; move it to messages/ja.ts and en.ts: ${JSON.stringify(text)}`,
    );
  }
  process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === MODULE_PATH) main();

import { existsSync, globSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { extractTopLevelId } from "../../docs/doc-index.js";
import { isYamlDocument } from "../../shared/document-metadata.js";
import { readSpecdojoNamespace } from "../../shared/frontmatter-namespace.js";
import { load } from "../../shared/yaml.js";
import { cbtFail } from "./errors.js";
import type { CbtReportConfig } from "./types.js";

// 照合に要る、リポジトリのファイルから分かる事実。パスはどれもリポジトリの根からの相対で `/` 区切り。
export interface CbtMatchContext {
  // `test_files` に合うファイル。収集一覧に現れないファイル（`uncollected-file`）を見つけるために使う。
  testFiles: string[];
  // `documents` の範囲にある文書の ID（Markdown の `specdojo.id`、YAML の根か `x-spec-meta` の `id`）。
  // 正本の文書 ID の存在を調べる。I/F 仕様は YAML で書くため、Markdown だけでは足りない。
  documentIds: string[];
  // `documents` の範囲にあるファイル。正本の文書がコードスパンのファイル名のときに引く。
  documentFiles: string[];
  // `manual_records` の下のファイル（人が行うテストの記録、K-01）。
  manualRecordFiles: string[];
}

const SKIPPED_DIRECTORIES = new Set(["node_modules"]);

function toPosix(relative: string): string {
  return relative.split(path.sep).join("/");
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

// ディレクトリの下のファイルを、隠しファイル・隠しディレクトリと node_modules を除いて返す。
export function walkFiles(root: string, relative: string): string[] {
  const directory = path.resolve(root, relative);
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const child = relative === "" ? entry.name : `${relative.replace(/\/+$/, "")}/${entry.name}`;
    if (entry.name.startsWith(".")) return [];
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name) ? [] : walkFiles(root, child);
    }
    return entry.isFile() ? [child] : [];
  });
}

// `**/*.test.ts` のような広い範囲でも、依存パッケージのテストは数えない。
function listTestFiles(root: string, patterns: readonly string[]): string[] {
  const files = globSync([...patterns], {
    cwd: root,
    withFileTypes: true,
    exclude: (entry) => SKIPPED_DIRECTORIES.has(entry.name),
  })
    .filter((entry) => entry.isFile())
    .map((entry) => toPosix(path.relative(root, path.resolve(entry.parentPath, entry.name))));
  return [...new Set(files)].sort(compareText);
}

function listDocumentFiles(root: string, config: CbtReportConfig): string[] {
  const files = config.documents.flatMap((entry, index) => {
    const absolute = path.resolve(root, entry);
    if (!existsSync(absolute)) {
      cbtFail(`${config.configPath}: documents[${index}]`, `${entry} does not exist`);
    }
    return statSync(absolute).isDirectory() ? walkFiles(root, entry) : [entry.replace(/^\.\//, "")];
  });
  return [...new Set(files)].sort(compareText);
}

// 文書の ID を読む。ID のない文書と、YAML として読めないファイルは、文書の索引と同じく数えない。
function documentIdOf(root: string, file: string): string | null {
  const isMarkdown = file.endsWith(".md");
  if (!isMarkdown && !isYamlDocument(file)) return null;
  const content = readFileSync(path.resolve(root, file), "utf8");
  if (isMarkdown) {
    const { id } = readSpecdojoNamespace(content);
    return typeof id === "string" && id.trim().length > 0 ? id.trim() : null;
  }
  try {
    return extractTopLevelId(load(content)) ?? null;
  } catch {
    return null;
  }
}

// 設定の `test_files`・`documents`・`manual_records` から、照合に要るファイルの一覧を作る。
// `documents` に存在しないパスがあれば検査不能とする。`manual_records` がなければ記録は 0 件とする。
export function loadMatchContext(root: string, config: CbtReportConfig): CbtMatchContext {
  const documentFiles = listDocumentFiles(root, config);
  const documentIds = documentFiles.flatMap((file) => documentIdOf(root, file) ?? []);
  const records = config.manualRecords;
  const manualRecordFiles =
    records !== null && existsSync(path.resolve(root, records))
      ? walkFiles(root, records).sort(compareText)
      : [];
  return {
    testFiles: listTestFiles(root, config.testFiles),
    documentIds: [...new Set(documentIds)].sort(compareText),
    documentFiles,
    manualRecordFiles,
  };
}

// CBT 向けの派生レポートを書く、または書かずに今の出力と比べる（PJR-6FRM の段 5）。

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isRecord } from "../../shared/catalog-render.js";
import type { OutputLocale } from "../../shared/output-locale.js";
import { testDocsTranslator } from "../messages/index.js";
import { CbtInputError, cbtFail } from "./errors.js";
import { evaluateCbt } from "./evaluate.js";
import { buildCbtReport, CBT_REPORT_FORMAT, type CbtReport } from "./report.js";
import { CBT_REPORT_MARKDOWN_MARKER, renderCbtReportMarkdown } from "./report-markdown.js";
import { committedVersionOf } from "./repository-state.js";
import type { CbtFindingKind } from "./types.js";

export const CBT_REPORT_JSON = "cbt-report.json";
export const CBT_REPORT_MARKDOWN = "cbt-report.md";

export interface CbtGenerateOptions {
  // 設定と、設定に書いたパスの基準のディレクトリ。
  root: string;
  configPath: string;
  commit: string | null;
  // true のとき書き込まず、今の出力との差だけを調べる。
  check: boolean;
  failOn: readonly CbtFindingKind[];
  // 生成する文の言語。省略時は日本語。
  locale?: OutputLocale;
}

export interface CbtGenerateOutcome {
  report: CbtReport;
  files: Array<{ path: string; changed: boolean }>;
}

interface OutputFile {
  path: string;
  content: string;
  // 今あるファイルが本機能の出力か。
  isOwn: (text: string) => boolean;
}

function isOwnJson(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) && parsed.format === CBT_REPORT_FORMAT;
  } catch {
    return false;
  }
}

// 今あるファイルを読む。なければ null。本機能の出力でなければ検査不能とし、上書きしない。
async function readExisting(root: string, file: OutputFile): Promise<string | null> {
  let text: string;
  try {
    text = await readFile(path.resolve(root, file.path), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new CbtInputError(`${file.path}: cannot read the previous output`, { cause: error });
  }
  if (!file.isOwn(text)) {
    cbtFail(
      file.path,
      "already exists and is not an output of this command; move it or change out_dir",
    );
  }
  return text;
}

async function writeOutput(root: string, file: OutputFile): Promise<void> {
  const target = path.resolve(root, file.path);
  try {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content, "utf8");
  } catch (error) {
    throw new CbtInputError(`${file.path}: cannot write the report`, { cause: error });
  }
}

export async function generateCbtReport(options: CbtGenerateOptions): Promise<CbtGenerateOutcome> {
  const { root, check } = options;
  // `--config` に絶対パスを渡しても、出力には基準のディレクトリからの相対で残す。
  const configPath = path
    .relative(root, path.resolve(root, options.configPath))
    .split(path.sep)
    .join("/");
  const t = testDocsTranslator(options.locale);
  const evaluation = await evaluateCbt(root, configPath, { commit: options.commit, t });
  const report = buildCbtReport(evaluation, {
    t,
    failOn: options.failOn,
    documentCommit: (file) => committedVersionOf(path.resolve(root, file)),
  });
  const { outDir } = evaluation.config;
  const outputs: OutputFile[] = [
    {
      path: path.posix.join(outDir, CBT_REPORT_JSON),
      content: `${JSON.stringify(report, null, 2)}\n`,
      isOwn: isOwnJson,
    },
    {
      path: path.posix.join(outDir, CBT_REPORT_MARKDOWN),
      content: renderCbtReportMarkdown(report, t),
      isOwn: (text) => text.startsWith(CBT_REPORT_MARKDOWN_MARKER),
    },
  ];
  // どちらかを書く前に、両方を確かめる。
  const files: Array<{ output: OutputFile; changed: boolean }> = [];
  for (const output of outputs) {
    files.push({ output, changed: (await readExisting(root, output)) !== output.content });
  }
  if (!check) {
    for (const { output, changed } of files) if (changed) await writeOutput(root, output);
  }
  return { report, files: files.map(({ output, changed }) => ({ path: output.path, changed })) };
}

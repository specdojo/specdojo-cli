import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import type { OutputLocale } from "../shared/output-locale.js";
import { analyzeTestDocs, termOutPath, type Analysis } from "./analyze.js";
import { parseTestDocsConfig, resolveTestDocsConfig } from "./config.js";
import { testDocsTranslator, type TestDocsTranslator } from "./messages/index.js";
import { mergeTestRecords, parseReport } from "./reports.js";
import { readRequirementDocument } from "./requirements.js";
import { renderTermDocument, renderTraceDocument } from "./render.js";
import type { Finding, FindingKind, TestDocsConfig, TestRecord } from "./types.js";

export const FINDING_KINDS: readonly FindingKind[] = [
  "unknown-id",
  "untested",
  "out-of-population",
  "unassigned-in-term",
  "missing-in-term",
  "unmapped-test",
];

// 既定で終了コード 1 にする検査（PJR-N8ZH: 存在しない ID とテストの無い要求）。
export const DEFAULT_FAIL_ON: readonly FindingKind[] = ["unknown-id", "untested"];

export interface GenerateOptions {
  // 設定と設定に書いたパスの基準ディレクトリ。
  root: string;
  configPath: string;
  // true のとき書き込まず、生成結果と既存のファイルの差を報告する。
  check: boolean;
  failOn: readonly FindingKind[];
  // 文書と診断の言語。省くと既定（日本語）。
  locale?: OutputLocale;
}

export interface GeneratedFile {
  path: string;
  content: string;
  changed: boolean;
}

export interface GenerateOutcome {
  files: GeneratedFile[];
  findings: Finding[];
  failing: Finding[];
}

async function readText(root: string, relative: string, purpose: string): Promise<string> {
  try {
    return await readFile(path.resolve(root, relative), "utf8");
  } catch (error) {
    throw new Error(`${relative}: cannot read ${purpose}`, { cause: error });
  }
}

async function readOptional(root: string, relative: string): Promise<string | undefined> {
  try {
    return await readFile(path.resolve(root, relative), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error(`${relative}: cannot read the previous generated document`, { cause: error });
  }
}

export async function loadTestDocsConfig(
  root: string,
  configPath: string,
  t: TestDocsTranslator,
): Promise<TestDocsConfig> {
  const raw = parseTestDocsConfig(await readText(root, configPath, "config"), configPath);
  const indexContents = new Map<string, string>();
  for (const { catalog } of raw.catalogs) {
    if (catalog.indexPath !== null) {
      indexContents.set(
        catalog.indexPath,
        await readText(root, catalog.indexPath, "catalog index"),
      );
    }
  }
  return resolveTestDocsConfig(raw, indexContents, t);
}

async function readRecords(
  root: string,
  config: TestDocsConfig,
  t: TestDocsTranslator,
): Promise<Map<string, TestRecord[]>> {
  const records = new Map<string, TestRecord[]>();
  for (const catalog of config.catalogs) {
    const reports: TestRecord[][] = [];
    for (const report of catalog.reports) {
      reports.push(
        parseReport(await readText(root, report.path, `${report.format} report`), report, t),
      );
    }
    records.set(catalog.level, mergeTestRecords(reports));
  }
  return records;
}

async function formatMarkdown(root: string, relative: string, content: string): Promise<string> {
  const filePath = path.resolve(root, relative);
  const options = (await resolveConfig(filePath)) ?? {};
  return format(content, { ...options, filepath: filePath, parser: "markdown" });
}

export async function buildTestDocs(
  root: string,
  configPath: string,
  t: TestDocsTranslator,
): Promise<{
  analysis: Analysis;
  files: Array<{ path: string; content: string; existing: string | undefined }>;
}> {
  const config = await loadTestDocsConfig(root, configPath, t);
  const requirementDocuments = [];
  for (const source of config.requirements) {
    requirementDocuments.push(
      readRequirementDocument(await readText(root, source.path, "requirement document"), source),
    );
  }
  const records = await readRecords(root, config, t);
  const outPaths = config.catalogs.flatMap((catalog) =>
    catalog.targets.map((target) => termOutPath(catalog, target)),
  );
  if (config.trace !== null) outPaths.push(config.trace.out);
  const existing = new Map<string, string>();
  for (const outPath of outPaths) {
    const content = await readOptional(root, outPath);
    if (content !== undefined) existing.set(outPath, content);
  }
  const analysis = analyzeTestDocs({ config, requirementDocuments, records, existing, t });
  const files = analysis.terms.map((view) => ({
    path: view.outPath,
    content: renderTermDocument(view, config, existing.get(view.outPath), t),
    existing: existing.get(view.outPath),
  }));
  if (config.trace !== null && analysis.trace !== null) {
    files.push({
      path: config.trace.out,
      content: renderTraceDocument(
        analysis.trace,
        config,
        requirementDocuments,
        existing.get(config.trace.out),
        t,
      ),
      existing: existing.get(config.trace.out),
    });
  }
  return { analysis, files };
}

export async function generateTestDocs(options: GenerateOptions): Promise<GenerateOutcome> {
  const t = testDocsTranslator(options.locale);
  const { analysis, files } = await buildTestDocs(options.root, options.configPath, t);
  const generated: GeneratedFile[] = [];
  for (const file of files) {
    const content = await formatMarkdown(options.root, file.path, file.content);
    const changed = content !== file.existing;
    if (changed && !options.check) {
      const target = path.resolve(options.root, file.path);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content, "utf8");
    }
    generated.push({ path: file.path, content, changed });
  }
  return {
    files: generated,
    findings: analysis.findings,
    failing: analysis.findings.filter((finding) => options.failOn.includes(finding.kind)),
  };
}

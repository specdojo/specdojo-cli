#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { globFilesSync } from "./glob-files.js";
import {
  checkTranslationStructure,
  parseGlossary,
  sourcePathOf,
  type TranslationFinding,
} from "./translation-structure.js";
import { load } from "./yaml.js";

const DEFAULT_PATTERNS = ["docs/en/**/*.md"];
const DEFAULT_IGNORE = ["**/generated/**"];
// 訳語の正本は製品の用語集。完成例の題材の業務の語だけは、完成例の用語集が定める。
const DEFAULT_GLOSSARIES = [
  "docs/ja/product/**/gl-*.yaml",
  "docs/ja/specdojo/samples/gl-sample.yaml",
];
const USAGE =
  "Usage: specdojo-docs-lint translation-structure [--glossary <path or glob>] [--strict] [<Markdown path or glob> ...]";

/** 翻訳の `docs/<locale>/translated-from.yaml` にある記録。frontmatter に書けない雛形などに使う。 */
function listedRecordOf(translationPath: string): unknown {
  const match = /^(.*?docs\/[^/]+)\/(.+)$/u.exec(translationPath.split("\\").join("/"));
  const listPath = match ? `${match[1]}/translated-from.yaml` : undefined;
  if (!match || !listPath || !existsSync(listPath)) return undefined;
  const parsed = load(readFileSync(listPath, "utf8")) as { files?: Record<string, unknown> } | null;
  return parsed?.files?.[match[2]!];
}

export interface TranslationReport {
  translation: string;
  findings: TranslationFinding[];
}

export function validateTranslationStructure(
  files: string[],
  glossaryFiles: string[],
): TranslationReport[] {
  const glossary = glossaryFiles.flatMap((file) => parseGlossary(readFileSync(file, "utf8")));
  return files.map((translationPath) => {
    const translation = readFileSync(translationPath, "utf8");
    const sourcePath = sourcePathOf(translationPath, translation);
    if (!sourcePath || !existsSync(sourcePath)) {
      const message = sourcePath
        ? `source not found: ${sourcePath}`
        : "not a translation under docs/<locale>/";
      return {
        translation: translationPath,
        findings: [{ kind: "version", severity: "error", message }],
      };
    }
    const source = readFileSync(sourcePath, "utf8");
    return {
      translation: translationPath,
      findings: checkTranslationStructure(
        {
          source,
          translation,
          sourcePath,
          translationPath,
          listedRecord: listedRecordOf(translationPath),
        },
        glossary,
      ),
    };
  });
}

function countBy(findings: TranslationFinding[], severity: TranslationFinding["severity"]): number {
  return findings.filter((finding) => finding.severity === severity).length;
}

export function formatTranslationReports(reports: TranslationReport[]): string {
  const lines = reports.flatMap(({ translation, findings }) => {
    if (findings.length === 0) return [`${translation}: ok`];
    return [
      `${translation}: ${countBy(findings, "error")} errors, ${countBy(findings, "warning")} warnings`,
      ...findings.map(
        ({ kind, severity, line, message }) =>
          `  - ${severity} [${kind}]${line ? ` line ${line}` : ""}: ${message}`,
      ),
    ];
  });
  const all = reports.flatMap(({ findings }) => findings);
  const failed = reports.filter(({ findings }) => countBy(findings, "error") > 0).length;
  lines.push(
    `Translations: ${reports.length} (with errors ${failed}); errors ${countBy(all, "error")}, warnings ${countBy(all, "warning")}`,
  );
  return lines.join("\n");
}

function main(): void {
  const patterns: string[] = [];
  const glossaries: string[] = [];
  let strict = false;
  const args = process.argv.slice(2);
  while (args.length > 0) {
    const arg = args.shift()!;
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      return;
    }
    if (arg === "--strict") strict = true;
    else if (arg === "--glossary" && args.length > 0) glossaries.push(args.shift()!);
    else if (arg.startsWith("--")) {
      console.error(USAGE);
      process.exitCode = 2;
      return;
    } else patterns.push(arg);
  }

  const targets = patterns.length > 0 ? patterns : DEFAULT_PATTERNS;
  const files = globFilesSync(targets, { ignore: DEFAULT_IGNORE });
  if (files.length === 0) {
    console.error(`No Markdown files matched: ${targets.join(", ")}`);
    process.exitCode = 1;
    return;
  }
  const reports = validateTranslationStructure(
    files,
    globFilesSync(glossaries.length > 0 ? glossaries : DEFAULT_GLOSSARIES, {
      ignore: DEFAULT_IGNORE,
    }),
  );
  console.log(formatTranslationReports(reports));
  const findings = reports.flatMap((report) => report.findings);
  if (findings.some(({ severity }) => strict || severity === "error")) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

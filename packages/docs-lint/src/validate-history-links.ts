#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { basename, posix, resolve } from "node:path";
import { globFilesSync } from "./glob-files.js";
import { findForbiddenLinks } from "./history-links.js";
import { noTargetsMessage } from "./messages.js";

// 履歴蓄積ファイル（plan / result / pjr-NNNN-<topic> 等）の、project の置き場からの glob。
// pjr-index.md は個票セルを Markdown リンクで参照する登録簿本体のため対象外にする。
const HISTORY_FILE_PATTERNS = [
  "exec/plans/**/*.md",
  "exec/results/**/*.md",
  "execution/runs/**/plan.md",
  "execution/runs/**/result.md",
  "controls/project-register/pjr-*.md",
];
const DEFAULT_IGNORE = ["**/pjr-index.md"];
// この下は、設定に無い project も検査する。
const DEFAULT_PROJECTS_DIR = "docs/ja/projects";

/** 設定の `projects.<project-id>.base_path`。設定が無い・読めないときは空にする。 */
function configuredBasePaths(): string[] {
  let projects: unknown;
  try {
    const config = JSON.parse(readFileSync(resolve(".specdojo/specdojo.config.json"), "utf8")) as {
      projects?: unknown;
    } | null;
    projects = config?.projects;
  } catch {
    return [];
  }
  if (typeof projects !== "object" || projects === null) return [];
  return Object.values(projects).flatMap((project: { base_path?: unknown } | null) => {
    const basePath = project?.base_path;
    if (typeof basePath !== "string" || basePath.trim() === "") return [];
    const directory = posix.normalize(`${basePath.trim().replaceAll("\\", "/")}/`).slice(0, -1);
    // リポジトリの最上位や外は、project の文書だけの置き場ではないため探さない。
    return directory === "." || /^(?:\.\.)?(?:\/|$)/.test(directory) ? [] : [directory];
  });
}

function defaultPatterns(): string[] {
  const directories = new Set([
    DEFAULT_PROJECTS_DIR,
    ...configuredBasePaths().filter((path) => !path.startsWith(`${DEFAULT_PROJECTS_DIR}/`)),
  ]);
  return [...directories].flatMap((directory) =>
    HISTORY_FILE_PATTERNS.map((pattern) => `${directory}/**/${pattern}`),
  );
}

function parseArgs(): { patterns: string[]; ignore: string[]; allowEmpty: boolean } {
  const args = process.argv.slice(2);
  const patterns: string[] = [];
  const ignore: string[] = [];
  let allowEmpty = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--data") {
      const p = args[++i];
      if (p) patterns.push(p);
    } else if (args[i] === "--ignore") {
      const p = args[++i];
      if (p) ignore.push(p);
    } else if (args[i] === "--allow-empty") {
      allowEmpty = true;
    } else {
      patterns.push(args[i]);
    }
  }

  return {
    patterns: patterns.length > 0 ? patterns : defaultPatterns(),
    ignore: ignore.length > 0 ? ignore : DEFAULT_IGNORE,
    allowEmpty,
  };
}

function main(): void {
  const { patterns, ignore, allowEmpty } = parseArgs();

  const files = globFilesSync(patterns, { absolute: false, ignore });

  if (files.length === 0) {
    const message = noTargetsMessage(patterns, allowEmpty);
    if (allowEmpty) {
      console.log(message);
      return;
    }
    console.error(message);
    process.exitCode = 1;
    return;
  }

  let hasError = false;

  for (const filePath of files) {
    const content = readFileSync(resolve(filePath), "utf8");
    const findings = findForbiddenLinks(content, {
      allowLegacyConventionsReference:
        basename(filePath) === "plan.md" || /\/exec\/plans\//.test(filePath),
    });

    if (findings.length === 0) {
      console.log(`${filePath}: valid`);
      continue;
    }

    hasError = true;
    console.error(`${filePath}: invalid`);
    for (const finding of findings) {
      console.error(`  - ${filePath}:${finding.line}:${finding.column}: ${finding.reason}`);
    }
  }

  if (hasError) process.exitCode = 1;
}

main();

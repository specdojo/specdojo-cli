import { stripVTControlCharacters } from "node:util";
import { isRecord } from "../../shared/catalog-render.js";
import { readPlaywrightSpecs } from "../reports.js";
import type { TestState } from "../types.js";
import { type CollectedTests, collectedFilePath } from "./collected.js";
import { cbtFail } from "./errors.js";
import type { InventoryMode, InventoryTest } from "./types.js";

export const PLAYWRIGHT_LIST_COMMAND = "playwright test --list --forbid-only --reporter=json";

// `playwright test` の引数（1.66 の CLI）。テストを絞り込むか、絞り込まないかを見分けるために持つ。
// どちらにもない引数は、絞り込みかどうか分からないため失敗にする。
const NARROWING_OPTIONS = new Set([
  "--grep",
  "--grep-invert",
  "--last-failed",
  "--only-changed",
  "--test-list",
  "--test-list-invert",
]);
const FLAG_OPTIONS = new Set([
  "-x",
  "--fail-on-flaky-tests",
  "--forbid-only",
  "--fully-parallel",
  "--headed",
  "--ignore-snapshots",
  "--list",
  "--pass-with-no-tests",
  "--quiet",
]);
// `--shard` と `--project` は、引数でなく config の値で見分ける。
const VALUE_OPTIONS = new Set([
  "-c",
  "-j",
  "--add-reporter",
  "--browser",
  "--config",
  "--global-timeout",
  "--last-failed-file",
  "--max-failures",
  "--output",
  "--repeat-each",
  "--reporter",
  "--retries",
  "--shard",
  "--timeout",
  "--trace",
  "--tsconfig",
  "--update-source-method",
  "--workers",
]);

const MODES: Record<TestState, InventoryMode> = {
  active: "run",
  skip: "skip",
  todo: "todo",
  fixme: "fixme",
};

function regenerateHint(): string {
  return `create it again with: ${PLAYWRIGHT_LIST_COMMAND}`;
}

// `playwright test` の引数に、絞り込みがあれば止める。名前の絞り込みは config.grep に残らないため、
// 引数で見分ける。
function checkArguments(argv: unknown, path: string): void {
  if (!Array.isArray(argv) || !argv.every((value) => typeof value === "string")) {
    cbtFail(
      `${path}: config.argv`,
      "is missing, so narrowed tests cannot be detected; use a Playwright version that writes it",
    );
  }
  if (argv[2] !== "test") {
    cbtFail(`${path}: config.argv`, `is not a "playwright test" run; ${regenerateHint()}`);
  }
  const terminator = argv.indexOf("--");
  // `--` の後ろは、Playwright がテストの絞り込みに使わない。
  const args = argv.slice(3, terminator < 0 ? undefined : terminator);
  if (!args.includes("--list")) {
    cbtFail(
      `${path}: config.argv`,
      `has no --list: an execution report cannot replace the list of tests; ${regenerateHint()}`,
    );
  }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const narrowed = (): never =>
      cbtFail(
        `${path}: config.argv`,
        `${arg} narrows the tests; list every test and ${regenerateHint()}`,
      );
    if (!arg.startsWith("-")) narrowed();
    const equals = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const name = equals < 0 ? arg : arg.slice(0, equals);
    if (NARROWING_OPTIONS.has(name) || /^-[gG]/.test(name)) narrowed();
    if (equals < 0 && FLAG_OPTIONS.has(name)) continue;
    if (name === "--project") {
      // 値を並べて書ける（`--project desktop mobile`）。`=` で書いたときは 1 つだけを取る。
      while (equals < 0 && index + 1 < args.length && !args[index + 1].startsWith("-")) index += 1;
      continue;
    }
    if (VALUE_OPTIONS.has(name)) {
      if (equals < 0) index += 1;
      continue;
    }
    // 短い形に値をつなげたもの（`-j4`・`-cfile`）。
    if (/^-[cj]./.test(name)) continue;
    cbtFail(
      `${path}: config.argv`,
      `cannot tell whether ${arg} narrows the tests; remove it and ${regenerateHint()}`,
    );
  }
}

function checkErrors(errors: unknown, path: string): void {
  if (!Array.isArray(errors)) cbtFail(`${path}: errors`, "must be a list");
  if (errors.length === 0) return;
  const messages = errors.map((error) => {
    const message = isRecord(error) && typeof error.message === "string" ? error.message : "";
    return stripVTControlCharacters(message).split("\n")[0] || "unknown error";
  });
  cbtFail(`${path}: errors`, `Playwright could not list every test: ${messages.join("; ")}`);
}

interface PlaywrightProject {
  id: string;
  retries: number;
}

function readProjects(config: Record<string, unknown>, path: string): PlaywrightProject[] {
  const { projects, filteredProjects } = config;
  if (!Array.isArray(projects) || !Array.isArray(filteredProjects)) {
    cbtFail(
      `${path}: config`,
      "projects or filteredProjects is missing, so narrowed projects cannot be detected; use a Playwright version that writes them",
    );
  }
  const selected = new Set(
    filteredProjects.filter(isRecord).map((project) => project.__projectId ?? project.name),
  );
  return projects.filter(isRecord).map((project, index) => {
    const { id, name, retries } = project;
    if (typeof id !== "string" || typeof retries !== "number") {
      cbtFail(`${path}: config.projects[${index}]`, "id or retries is missing");
    }
    if (!selected.has(id)) {
      cbtFail(
        `${path}: config.filteredProjects`,
        `the project ${JSON.stringify(name ?? id)} was left out by --project; list every project and ${regenerateHint()}`,
      );
    }
    return { id, retries };
  });
}

// 設定の grepInvert と、配列で書いた grep は JSON に残る。1 つの正規表現の grep は既定値と同じ `{}` に
// なるため、ここでは見分けられない（PJR-DZ5Q の対応結果）。
function checkConfigGrep(config: Record<string, unknown>, path: string): void {
  const projects = Array.isArray(config.filteredProjects)
    ? config.filteredProjects.filter(isRecord)
    : [];
  for (const source of [config, ...projects]) {
    for (const key of ["grep", "grepInvert"] as const) {
      const value = source[key];
      const isSet = Array.isArray(value)
        ? value.length > 0
        : key === "grepInvert" && value !== null && value !== undefined;
      if (isSet) {
        cbtFail(`${path}: config.${key}`, `narrows the tests; remove it and ${regenerateHint()}`);
      }
    }
  }
}

// Playwright の `--list` の JSON から、すべてのテストを project ごとに 1 件ずつ読む。
export function collectPlaywrightTests(
  text: string,
  path: string,
  repositoryRoot: string,
): CollectedTests {
  let report: unknown;
  try {
    report = JSON.parse(text);
  } catch (error) {
    cbtFail(path, `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const config = isRecord(report) ? report.config : undefined;
  if (!isRecord(report) || !isRecord(config) || !Array.isArray(report.suites)) {
    cbtFail(path, `is not a Playwright JSON report; ${regenerateHint()}`);
  }
  const { rootDir, version } = config;
  if (typeof rootDir !== "string" || typeof version !== "string") {
    cbtFail(`${path}: config`, "rootDir or version is missing");
  }
  checkErrors(report.errors, path);
  checkArguments(config.argv, path);
  if (config.forbidOnly !== true) {
    cbtFail(
      `${path}: config.forbidOnly`,
      `must be true, because the list does not show test.only; ${regenerateHint()}`,
    );
  }
  if (config.shard !== null && config.shard !== undefined) {
    cbtFail(`${path}: config.shard`, `lists only one shard; ${regenerateHint()}`);
  }
  const retries = new Map(
    readProjects(config, path).map((project) => [project.id, project.retries]),
  );
  checkConfigGrep(config, path);

  const tests: InventoryTest[] = [];
  for (const { record, projects } of readPlaywrightSpecs(text, {
    path,
    format: "playwright",
    pathPrefix: "",
  })) {
    const file = collectedFilePath(repositoryRoot, rootDir, record.file, path);
    for (const test of projects) {
      const retry = retries.get(test.projectId ?? "");
      if (retry === undefined) {
        cbtFail(path, `${record.titlePath.join(" > ")}: its project is not in config.projects`);
      }
      tests.push({
        file,
        titlePath: record.titlePath,
        project: test.project || null,
        line: record.line,
        mode: MODES[test.testState],
        retry,
        tags: test.tags,
      });
    }
  }
  return { tool: { name: "playwright", version }, tests };
}

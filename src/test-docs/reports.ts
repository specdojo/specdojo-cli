import path from "node:path";
import { isRecord } from "../shared/catalog-render.js";
import { normalizeTag, splitTitleTags } from "./tags.js";
import { testDocsTranslator, type TestDocsTranslator } from "./messages/index.js";
import type { ReportSource, TestRecord, TestResult, TestState } from "./types.js";
import { findUnreadableTag, parseXml, type XmlElement } from "./xml.js";

// JUnit のテスト名は describe とテスト名を区切り文字でつなぐ（Playwright は ` › `、Vitest は ` > `）。
const JUNIT_TITLE_SEPARATOR = / › | > /;

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function reportFilePath(prefix: string, file: string): string {
  const portable = file.replace(/\\/g, "/").replace(/^\.\//, "");
  return prefix.length === 0 ? portable : path.posix.join(prefix.replace(/\\/g, "/"), portable);
}

function stateFromAnnotation(type: string): TestState | null {
  if (type === "skip") return "skip";
  if (type === "fixme") return "fixme";
  if (type === "todo") return "todo";
  return null;
}

// annotation のうち tag として扱うもの（`req` は `@req:<値>`、`tag` は値をそのまま tag にする）。
function tagsFromAnnotation(type: string, description: string | null): string[] {
  if (description === null || description.trim().length === 0) return [];
  if (type === "req") return [`@req:${description.trim().replace(/^@req:/, "")}`];
  if (type === "tag" || type === "tags") {
    return description
      .split(/[\s,]+/)
      .filter((tag) => tag.length > 0)
      .map(normalizeTag);
  }
  return [];
}

interface Annotation {
  type: string;
  description: string | null;
}

function readAnnotations(value: unknown): Annotation[] {
  return asArray(value).flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const type = asString(entry.type);
    return type === null ? [] : [{ type, description: asString(entry.description) }];
  });
}

function playwrightTestResult(test: Record<string, unknown>): TestResult {
  if (asArray(test.results).length === 0) return "not-run";
  switch (asString(test.status)) {
    case "unexpected":
      return "failed";
    case "flaky":
      return "flaky";
    case "skipped":
      return "skipped";
    default:
      return asString(test.expectedStatus) === "skipped" ? "skipped" : "passed";
  }
}

// Playwright の test.status のうち、結果へ対応づけられる値。そのほかの値の結果は決められないため、
// 読む側が `knownStatus` を見て止める。
const PLAYWRIGHT_KNOWN_STATUSES = new Set(["expected", "unexpected", "flaky", "skipped"]);

// project（ブラウザなど）ごとの 1 件の結果。旧形式はこれを 1 件にまとめる。
export interface PlaywrightProjectResult {
  project: string | null;
  // レポートの config.projects の `id` と結ぶ ID。無ければ null。
  projectId: string | null;
  // この project のテストの tag（spec の tag と annotation）と状態。
  tags: string[];
  testState: TestState;
  // レポートの test.status のそのままの値。
  status: string | null;
  // status が結果へ対応づけられる値か。実行していないものは true。
  knownStatus: boolean;
  result: TestResult;
  // 実行の回数（再実行を含む）。
  attempts: number;
}

interface PlaywrightDeclaration {
  tags: string[];
  state: TestState;
  stateReason: string | null;
}

// spec と、そのうちの tests（project ごと）から、tag と状態を読む。
function playwrightDeclaration(
  spec: Record<string, unknown>,
  tests: Record<string, unknown>[],
): PlaywrightDeclaration {
  const annotations = tests.flatMap((test) => [
    ...readAnnotations(test.annotations),
    ...asArray(test.results)
      .filter(isRecord)
      .flatMap((result) => readAnnotations(result.annotations)),
  ]);
  const tags = [
    ...asArray(spec.tags).flatMap((tag) => (typeof tag === "string" ? [normalizeTag(tag)] : [])),
    ...annotations.flatMap((annotation) =>
      tagsFromAnnotation(annotation.type, annotation.description),
    ),
  ];
  let state: TestState = "active";
  let stateReason: string | null = null;
  for (const annotation of annotations) {
    const annotated = stateFromAnnotation(annotation.type);
    if (annotated !== null) {
      state = annotated;
      stateReason = annotation.description?.trim() || null;
      break;
    }
  }
  if (state === "active" && tests.some((test) => asString(test.expectedStatus) === "skipped")) {
    state = "skip";
  }
  return { tags: [...new Set(tags)], state, stateReason };
}

function playwrightProjectResult(
  spec: Record<string, unknown>,
  test: Record<string, unknown>,
): PlaywrightProjectResult {
  const status = asString(test.status);
  const attempts = asArray(test.results).length;
  const declaration = playwrightDeclaration(spec, [test]);
  return {
    project: asString(test.projectName),
    projectId: asString(test.projectId),
    tags: declaration.tags,
    testState: declaration.state,
    status,
    knownStatus: attempts === 0 || (status !== null && PLAYWRIGHT_KNOWN_STATUSES.has(status)),
    result: playwrightTestResult(test),
    attempts,
  };
}

// 同じテストの、プロジェクト（ブラウザなど）ごと・レポートごとの結果を 1 件にまとめる。
// 1 つでも失敗があれば失敗とする。
function aggregateResults(results: TestResult[]): TestResult {
  const executed = results.filter((result) => result !== "not-run");
  if (executed.length === 0) return "not-run";
  if (executed.includes("failed")) return "failed";
  if (executed.includes("flaky")) return "flaky";
  if (executed.every((result) => result === "skipped")) return "skipped";
  return "passed";
}

function playwrightSpecRecord(
  spec: Record<string, unknown>,
  describes: string[],
  file: string,
  source: ReportSource,
  order: number,
  projectResults: PlaywrightProjectResult[],
): TestRecord {
  const { tags, state, stateReason } = playwrightDeclaration(
    spec,
    asArray(spec.tests).filter(isRecord),
  );
  const title = asString(spec.title) ?? "";
  return {
    file: reportFilePath(source.pathPrefix, asString(spec.file) ?? file),
    titlePath: [...describes, title],
    title,
    describe: describes[0] ?? null,
    line: asNumber(spec.line),
    order,
    tags,
    state,
    stateReason,
    result: aggregateResults(projectResults.map((entry) => entry.result)),
  };
}

// Playwright の spec 1 件。`record` は旧形式と同じく project をまとめた結果、`projects` はまとめる前の結果。
export interface PlaywrightSpecEntry {
  record: TestRecord;
  // レポートの spec の ID。無ければ null。
  specId: string | null;
  projects: PlaywrightProjectResult[];
}

// Playwright の JSON レポーターの出力を、project をまとめる前の結果とともに読む。
// 最上位の suite はテストコードのファイルに当たる。
export function readPlaywrightSpecs(text: string, source: ReportSource): PlaywrightSpecEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${source.path}: invalid Playwright JSON report`, { cause: error });
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.suites)) {
    throw new Error(`${source.path}: Playwright JSON report must have a suites array`);
  }
  const entries: PlaywrightSpecEntry[] = [];
  const walk = (suite: Record<string, unknown>, describes: string[], file: string): void => {
    for (const spec of asArray(suite.specs).filter(isRecord)) {
      const projects = asArray(spec.tests)
        .filter(isRecord)
        .map((test) => playwrightProjectResult(spec, test));
      entries.push({
        record: playwrightSpecRecord(spec, describes, file, source, entries.length, projects),
        specId: asString(spec.id),
        projects,
      });
    }
    for (const child of asArray(suite.suites).filter(isRecord)) {
      walk(child, [...describes, asString(child.title) ?? ""], file);
    }
  };
  for (const fileSuite of parsed.suites.filter(isRecord)) {
    walk(fileSuite, [], asString(fileSuite.file) ?? asString(fileSuite.title) ?? "");
  }
  return entries;
}

// Playwright の JSON レポーターの出力を読む（旧形式）。project ごとの結果は 1 件にまとめる。
export function parsePlaywrightReport(
  text: string,
  source: ReportSource,
  t: TestDocsTranslator = testDocsTranslator(),
): TestRecord[] {
  return readPlaywrightSpecs(text, source).map(({ record, projects }) => {
    const unknown = projects.find((project) => !project.knownStatus);
    if (unknown !== undefined) {
      throw new Error(
        t("error.unknownPlaywrightStatus", {
          path: source.path,
          test: record.titlePath.join(" > "),
          status: unknown.status ?? "-",
        }),
      );
    }
    return record;
  });
}

function findChildren(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter((child) => child.name === name);
}

function junitState(skipped: XmlElement | undefined): { state: TestState; reason: string | null } {
  if (skipped === undefined) return { state: "active", reason: null };
  const message = skipped.attributes.message?.trim() ?? "";
  const lowered = message.toLowerCase();
  if (lowered.includes("fixme")) return { state: "fixme", reason: null };
  if (lowered.includes("todo")) return { state: "todo", reason: null };
  return { state: "skip", reason: message.length > 0 && lowered !== "skipped" ? message : null };
}

function junitCaseRecord(
  testcase: XmlElement,
  suite: XmlElement | null,
  source: ReportSource,
  order: number,
): TestRecord {
  const { title: rawName, tags } = splitTitleTags(testcase.attributes.name ?? "");
  const segments = rawName.split(JUNIT_TITLE_SEPARATOR).map((segment) => segment.trim());
  const skipped = findChildren(testcase, "skipped")[0];
  let { state, reason } = junitState(skipped);
  for (const properties of findChildren(testcase, "properties")) {
    for (const property of findChildren(properties, "property")) {
      const name = property.attributes.name ?? "";
      const value = property.attributes.value ?? null;
      tags.push(...tagsFromAnnotation(name === "tag" ? "tags" : name, value));
      const annotated = stateFromAnnotation(name);
      if (annotated !== null && state !== "active") {
        state = annotated;
        reason = value?.trim() || reason;
      }
    }
  }
  const failed =
    findChildren(testcase, "failure").length > 0 || findChildren(testcase, "error").length > 0;
  const file =
    testcase.attributes.file ??
    testcase.attributes.classname ??
    suite?.attributes.file ??
    suite?.attributes.name ??
    "";
  const line = Number.parseInt(testcase.attributes.line ?? "", 10);
  return {
    file: reportFilePath(source.pathPrefix, file),
    titlePath: segments,
    title: segments[segments.length - 1] ?? "",
    describe: segments.length > 1 ? segments[0] : null,
    line: Number.isFinite(line) ? line : null,
    order,
    tags: [...new Set(tags)],
    state,
    stateReason: reason,
    result: failed ? "failed" : skipped !== undefined ? "skipped" : "passed",
  };
}

// JUnit XML の testcase 1 件。`name` と `suiteName` は、レポートの値のまま（分けず、tag も除かない）。
export interface JunitCaseEntry {
  record: TestRecord;
  name: string;
  suiteName: string | null;
}

// JUnit XML を読む。testsuite の入れ子を辿り、testcase ごとに 1 件とする。
export function readJunitCases(text: string, source: ReportSource): JunitCaseEntry[] {
  const root = parseXml(text, source.path);
  const entries: JunitCaseEntry[] = [];
  const walk = (element: XmlElement, suite: XmlElement | null): void => {
    for (const child of element.children) {
      if (child.name === "testcase") {
        entries.push({
          record: junitCaseRecord(child, suite, source, entries.length),
          name: child.attributes.name ?? "",
          suiteName: suite?.attributes.name ?? null,
        });
      } else if (child.name === "testsuite" || child.name === "testsuites") {
        walk(child, child.name === "testsuite" ? child : suite);
      }
    }
  };
  walk(root, null);
  if (!root.children.some((child) => child.name === "testsuites" || child.name === "testsuite")) {
    throw new Error(`${source.path}: JUnit XML report must have a testsuites or testsuite element`);
  }
  return entries;
}

// JUnit XML を読む（旧形式）。読めない要素を飛ばすと、失敗したテストが消えたり合格に見えたりするため止める。
export function parseJunitReport(
  text: string,
  source: ReportSource,
  t: TestDocsTranslator = testDocsTranslator(),
): TestRecord[] {
  const unreadable = findUnreadableTag(text);
  if (unreadable !== null) {
    throw new Error(
      t("error.unreadableTag", {
        path: source.path,
        name: unreadable.name,
        line: unreadable.line,
      }),
    );
  }
  return readJunitCases(text, source).map((entry) => entry.record);
}

export function parseReport(
  text: string,
  source: ReportSource,
  t: TestDocsTranslator,
): TestRecord[] {
  return source.format === "playwright"
    ? parsePlaywrightReport(text, source, t)
    : parseJunitReport(text, source, t);
}

function countTestcases(element: XmlElement): number {
  return element.children.reduce(
    (count, child) =>
      count +
      (child.name === "testcase"
        ? 1
        : child.name === "testsuite" || child.name === "testsuites"
          ? countTestcases(child)
          : 0),
    0,
  );
}

// JUnit XML の `tests` 属性と、実際の testcase の数が違う要素を返す（旧形式は使わない）。
// 書きかけのレポートや、道具が件数だけ数えて testcase を出さないレポートを見分けるため。
export function junitCountMismatches(text: string, source: ReportSource): string[] {
  const root = parseXml(text, source.path);
  const mismatches: string[] = [];
  const walk = (element: XmlElement): void => {
    for (const child of element.children) {
      if (child.name !== "testsuite" && child.name !== "testsuites") continue;
      const declared = Number.parseInt(child.attributes.tests ?? "", 10);
      const actual = countTestcases(child);
      if (Number.isFinite(declared) && declared !== actual) {
        const name = child.attributes.name ?? "";
        mismatches.push(
          `${source.path}: ${child.name}${name.length > 0 ? ` ${name}` : ""} declares tests="${declared}" but has ${actual} testcase elements`,
        );
      }
      walk(child);
    }
  };
  walk(root);
  return mismatches;
}

function recordKey(record: TestRecord): string {
  return [record.file, ...record.titlePath].join("\u0000");
}

// 複数のレポートを 1 つにする。同じテストは tag を合わせ、結果は project ごとの結果と同じ決まりでまとめる。
export function mergeTestRecords(reports: TestRecord[][]): TestRecord[] {
  const merged = new Map<string, TestRecord>();
  for (const records of reports) {
    for (const record of records) {
      const key = recordKey(record);
      const existing = merged.get(key);
      if (existing === undefined) {
        merged.set(key, { ...record, order: merged.size });
        continue;
      }
      existing.tags = [...new Set([...existing.tags, ...record.tags])];
      existing.line ??= record.line;
      existing.result = aggregateResults([existing.result, record.result]);
      if (existing.state === "active" && record.state !== "active") {
        existing.state = record.state;
        existing.stateReason = record.stateReason;
      }
    }
  }
  return [...merged.values()];
}

import path from "node:path";
import { isRecord } from "../shared/catalog-render.js";
import { normalizeTag, splitTitleTags } from "./tags.js";
import type { ReportSource, TestRecord, TestResult, TestState } from "./types.js";
import { parseXml, type XmlElement } from "./xml.js";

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

// プロジェクト（ブラウザなど）ごとの結果を 1 件にまとめる。1 つでも失敗があれば失敗とする。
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
): TestRecord {
  const tests = asArray(spec.tests).filter(isRecord);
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
  const title = asString(spec.title) ?? "";
  return {
    file: reportFilePath(source.pathPrefix, asString(spec.file) ?? file),
    titlePath: [...describes, title],
    title,
    describe: describes[0] ?? null,
    line: asNumber(spec.line),
    order,
    tags: [...new Set(tags)],
    state,
    stateReason,
    result: aggregateResults(tests.map(playwrightTestResult)),
  };
}

// Playwright の JSON レポーターの出力を読む。最上位の suite はテストコードのファイルに当たる。
export function parsePlaywrightReport(text: string, source: ReportSource): TestRecord[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${source.path}: invalid Playwright JSON report`, { cause: error });
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.suites)) {
    throw new Error(`${source.path}: Playwright JSON report must have a suites array`);
  }
  const records: TestRecord[] = [];
  const walk = (suite: Record<string, unknown>, describes: string[], file: string): void => {
    for (const spec of asArray(suite.specs).filter(isRecord)) {
      records.push(playwrightSpecRecord(spec, describes, file, source, records.length));
    }
    for (const child of asArray(suite.suites).filter(isRecord)) {
      walk(child, [...describes, asString(child.title) ?? ""], file);
    }
  };
  for (const fileSuite of parsed.suites.filter(isRecord)) {
    walk(fileSuite, [], asString(fileSuite.file) ?? asString(fileSuite.title) ?? "");
  }
  return records;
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

// JUnit XML を読む。testsuite の入れ子を辿り、testcase ごとに 1 件とする。
export function parseJunitReport(text: string, source: ReportSource): TestRecord[] {
  const root = parseXml(text, source.path);
  const records: TestRecord[] = [];
  const walk = (element: XmlElement, suite: XmlElement | null): void => {
    for (const child of element.children) {
      if (child.name === "testcase") {
        records.push(junitCaseRecord(child, suite, source, records.length));
      } else if (child.name === "testsuite" || child.name === "testsuites") {
        walk(child, child.name === "testsuite" ? child : suite);
      }
    }
  };
  walk(root, null);
  if (!root.children.some((child) => child.name === "testsuites" || child.name === "testsuite")) {
    throw new Error(`${source.path}: JUnit XML report must have a testsuites or testsuite element`);
  }
  return records;
}

export function parseReport(text: string, source: ReportSource): TestRecord[] {
  return source.format === "playwright"
    ? parsePlaywrightReport(text, source)
    : parseJunitReport(text, source);
}

function recordKey(record: TestRecord): string {
  return [record.file, ...record.titlePath].join("\u0000");
}

// 複数のレポートを 1 つにする。同じテストは tag を合わせ、未実行のものは実行した結果で置き換える。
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
      if (existing.result === "not-run") existing.result = record.result;
      if (existing.state === "active" && record.state !== "active") {
        existing.state = record.state;
        existing.stateReason = record.stateReason;
      }
    }
  }
  return [...merged.values()];
}

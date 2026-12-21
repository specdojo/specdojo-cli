import { isRecord } from "../shared/catalog-render.js";
import { load } from "../shared/yaml.js";
import { cbtFail } from "./cbt/errors.js";
import { CBT_REPORT_KIND, configKindOf } from "./config-kind.js";
import { codeSpans, parseTables, wikilinkIds, type MarkdownTable } from "./markdown.js";
import {
  isLabel,
  labelsOf,
  testDocsTranslator,
  type TestDocsLabel,
  type TestDocsTranslator,
} from "./messages/index.js";
import { parseRequirementKey } from "./tags.js";
import type {
  CatalogConfig,
  ReportFormat,
  ReportSource,
  RequirementRef,
  RequirementSource,
  TargetConfig,
  TestDocsConfig,
  TraceConfig,
} from "./types.js";

// 要求の項目単位で結ぶ段（PJR-N8ZH の決定: 受入・総合だけ）。
const TRACEABLE_LEVELS = new Set(["atc", "stc"]);

function fail(context: string, message: string): never {
  throw new Error(`${context}: ${message}`);
}

function optionalString(value: unknown, context: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail(context, "must be a string");
  return value;
}

function requiredString(value: unknown, context: string): string {
  const text = optionalString(value, context);
  if (text === null || text.trim().length === 0) fail(context, "is required");
  return text;
}

function stringList(value: unknown, context: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    fail(context, "must be a list of strings");
  }
  return value as string[];
}

function pairList(value: unknown, context: string): Array<[string, string]> {
  if (value === undefined || value === null) return [];
  if (!isRecord(value)) fail(context, "must be a mapping of item to content");
  return Object.entries(value).map(([key, entry]) => {
    if (typeof entry !== "string" && typeof entry !== "number") {
      fail(`${context}.${key}`, "must be a string");
    }
    return [key, String(entry)];
  });
}

function requirementRefs(values: string[], context: string): RequirementRef[] {
  return values.map((value, index) => {
    const ref = parseRequirementKey(value);
    if (ref === null) fail(`${context}[${index}]`, `must be <doc-id>:<item-id> (got ${value})`);
    return ref;
  });
}

export function readRequirementSource(value: unknown, context: string): RequirementSource {
  if (!isRecord(value)) fail(context, "must be a mapping");
  const population = value.population ?? true;
  if (typeof population !== "boolean") fail(`${context}.population`, "must be a boolean");
  return {
    path: requiredString(value.path, `${context}.path`),
    id: optionalString(value.id, `${context}.id`),
    itemPattern: optionalString(value.item_pattern, `${context}.item_pattern`),
    population,
    items: value.items === undefined ? null : stringList(value.items, `${context}.items`),
  };
}

function readReportSource(value: unknown, context: string): ReportSource {
  if (!isRecord(value)) fail(context, "must be a mapping");
  const format = requiredString(value.format, `${context}.format`);
  if (format !== "playwright" && format !== "junit") {
    fail(`${context}.format`, "must be playwright or junit");
  }
  return {
    path: requiredString(value.path, `${context}.path`),
    format: format satisfies ReportFormat,
    pathPrefix: optionalString(value.path_prefix, `${context}.path_prefix`) ?? "",
  };
}

export interface TargetOverride {
  term: string;
  id: string | null;
  title: string | null;
  requirements: RequirementRef[] | null;
  testPaths: string[] | null;
}

function readTargetOverride(value: unknown, context: string): TargetOverride {
  if (!isRecord(value)) fail(context, "must be a mapping");
  const has = (key: string): boolean => value[key] !== undefined;
  return {
    term: requiredString(value.term, `${context}.term`),
    id: optionalString(value.id, `${context}.id`),
    title: optionalString(value.title, `${context}.title`),
    requirements: has("requirements")
      ? requirementRefs(
          stringList(value.requirements, `${context}.requirements`),
          `${context}.requirements`,
        )
      : null,
    testPaths: has("test_paths") ? stringList(value.test_paths, `${context}.test_paths`) : null,
  };
}

// 対象の表の「確かめる要求項目」のセルを読む。`文書ID 項目ID` の後に続く `項目ID` は同じ文書の項目とする。
export function parseRequirementCell(cell: string): RequirementRef[] {
  const refs: RequirementRef[] = [];
  let currentDoc: string | null = null;
  for (const span of codeSpans(cell)) {
    const tagged =
      span.startsWith("@req:") || span.includes(":") ? parseRequirementKey(span) : null;
    if (tagged !== null) {
      refs.push(tagged);
      currentDoc = tagged.docId;
      continue;
    }
    const parts = span.split(/\s+/);
    if (parts.length === 2) {
      currentDoc = parts[0];
      refs.push({ docId: parts[0], itemId: parts[1] });
    } else if (parts.length === 1 && currentDoc !== null) {
      refs.push({ docId: currentDoc, itemId: parts[0] });
    }
  }
  return refs;
}

function findTargetTable(tables: MarkdownTable[]): MarkdownTable | null {
  return (
    tables.find(
      (table) =>
        (table.header[0] ?? "").includes("<term>") &&
        columnIndex(table.header, "column.testPaths") >= 0,
    ) ?? null
  );
}

// 対象の表は人が書くため、どの言語の列の名前でも読む。
function columnIndex(header: string[], key: TestDocsLabel): number {
  return (
    labelsOf(key)
      .map((label) => header.findIndex((cell) => cell.includes(label)))
      .find((index) => index >= 0) ?? -1
  );
}

const OVERVIEW_COLUMNS = [
  "column.requirementItems",
  "column.testPaths",
  "column.supportingSpecs",
  "column.displayName",
] as const;

// 概要へ写す列の名前。名前の決まった列は、書き出す文書の言語にする。
function overviewLabel(label: string, t: TestDocsTranslator): string {
  const key = OVERVIEW_COLUMNS.find((column) => isLabel(label, column));
  return key === undefined ? label : t(key);
}

// 概要に写さない列（分割の判断・括った理由）。
// i18n-exempt: 人が書く表の列を見分ける語。出力しない。
const DECISION_COLUMN = /判断|理由/;
const ENGLISH_DECISION_COLUMN = /decision|reason/i;

// 日本語の表では英語の語を見ない（今まで写していた列を落とさないため）。
function isDecisionColumn(label: string, header: string[]): boolean {
  const [japanese] = labelsOf("column.testPaths");
  return (
    DECISION_COLUMN.test(label) ||
    (ENGLISH_DECISION_COLUMN.test(label) && !header.some((cell) => cell.includes(japanese)))
  );
}

// カタログ概要（`<level>-index`）の対象の表から対象を読む。分割の判断・括った理由の列は概要に写さない。
export function readIndexTargets(
  content: string,
  level: string,
  indexPath: string,
  t: TestDocsTranslator = testDocsTranslator(),
): TargetConfig[] {
  const table = findTargetTable(parseTables(content));
  if (table === null)
    fail(indexPath, `target table with a ${t("column.testPaths")} column was not found`);
  const requirementColumn = columnIndex(table.header, "column.requirementItems");
  const pathColumn = columnIndex(table.header, "column.testPaths");
  const specColumn = columnIndex(table.header, "column.supportingSpecs");
  const titleColumn = columnIndex(table.header, "column.displayName");
  const overviewColumns = table.header
    .map((label, index) => ({ label, index }))
    .filter(({ label, index }) => index > 0 && !isDecisionColumn(label, table.header));
  return table.rows.map((row) => {
    const name = codeSpans(row[0] ?? "")[0] ?? (row[0] ?? "").trim();
    const prefix = `${level}-`;
    const term = name.startsWith(prefix) ? name.slice(prefix.length) : name;
    const cell = (index: number): string => (index >= 0 ? (row[index] ?? "") : "");
    const specIds = [...wikilinkIds(cell(specColumn)), ...codeSpans(cell(specColumn))];
    return {
      term,
      id: `${prefix}${term}`,
      title: titleColumn >= 0 && cell(titleColumn).length > 0 ? cell(titleColumn) : term,
      overview: overviewColumns.map(({ label, index }) => [overviewLabel(label, t), cell(index)]),
      requirements: parseRequirementCell(cell(requirementColumn)),
      testPaths: codeSpans(cell(pathColumn)),
      basedOn: [...new Set(specIds)],
    };
  });
}

// 対象の表の行と、設定に書いた対象（上書きと追加）を合わせる。
export function mergeTargets(
  fromIndex: TargetConfig[],
  overrides: TargetOverride[],
  level: string,
): TargetConfig[] {
  const targets = fromIndex.map((target) => ({ ...target }));
  for (const override of overrides) {
    let target = targets.find((entry) => entry.term === override.term);
    if (target === undefined) {
      target = {
        term: override.term,
        id: `${level}-${override.term}`,
        title: override.term,
        overview: [],
        requirements: [],
        testPaths: [],
        basedOn: [],
      };
      targets.push(target);
    }
    if (override.id !== null) target.id = override.id;
    if (override.title !== null) target.title = override.title;
    if (override.requirements !== null) target.requirements = override.requirements;
    if (override.testPaths !== null) target.testPaths = override.testPaths;
  }
  return targets;
}

export interface RawCatalog {
  catalog: Omit<CatalogConfig, "targets">;
  overrides: TargetOverride[];
}

function readCatalog(value: unknown, context: string): RawCatalog {
  if (!isRecord(value)) fail(context, "must be a mapping");
  const level = requiredString(value.level, `${context}.level`);
  const traceable = value.traceable ?? TRACEABLE_LEVELS.has(level);
  if (typeof traceable !== "boolean") fail(`${context}.traceable`, "must be a boolean");
  const reports = value.reports ?? [];
  if (!Array.isArray(reports)) fail(`${context}.reports`, "must be a list");
  const targets = value.targets ?? [];
  if (!Array.isArray(targets)) fail(`${context}.targets`, "must be a list");
  return {
    catalog: {
      level,
      traceable,
      outDir: requiredString(value.out_dir, `${context}.out_dir`),
      basedOn: stringList(value.based_on, `${context}.based_on`),
      indexPath: optionalString(value.index, `${context}.index`),
      reports: reports.map((entry, index) =>
        readReportSource(entry, `${context}.reports[${index}]`),
      ),
      context: pairList(value.context, `${context}.context`),
    },
    overrides: targets.map((entry, index) =>
      readTargetOverride(entry, `${context}.targets[${index}]`),
    ),
  };
}

function readTrace(value: unknown, context: string): TraceConfig | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) fail(context, "must be a mapping");
  return {
    out: requiredString(value.out, `${context}.out`),
    id: optionalString(value.id, `${context}.id`) ?? "trc-requirements-to-tests",
    title: optionalString(value.title, `${context}.title`),
    basedOn: stringList(value.based_on, `${context}.based_on`),
    levels: stringList(value.levels, `${context}.levels`),
    context: pairList(value.context, `${context}.context`),
  };
}

export interface RawTestDocsConfig {
  configPath: string;
  requirements: RequirementSource[];
  catalogs: RawCatalog[];
  trace: TraceConfig | null;
}

export function parseTestDocsConfig(text: string, configPath: string): RawTestDocsConfig {
  let parsed: unknown;
  try {
    parsed = load(text);
  } catch (error) {
    throw new Error(`${configPath}: invalid YAML`, { cause: error });
  }
  if (!isRecord(parsed)) fail(configPath, "must be a mapping");
  // `kind` のある設定を旧形式として解釈しない（PJR-6FRM）。CBT 向けの設定は cbt/config.ts が読む。
  if (configKindOf(parsed, configPath) !== "legacy") {
    cbtFail(
      configPath,
      `kind ${CBT_REPORT_KIND} is not a legacy config; it cannot be read as catalogs and trace`,
    );
  }
  const requirements = parsed.requirements ?? [];
  const catalogs = parsed.catalogs;
  if (!Array.isArray(requirements)) fail(`${configPath}: requirements`, "must be a list");
  if (!Array.isArray(catalogs) || catalogs.length === 0) {
    const hint =
      parsed.contracts !== undefined ? ` (set kind: ${CBT_REPORT_KIND} for the CBT report)` : "";
    fail(`${configPath}: catalogs`, `must be a non-empty list${hint}`);
  }
  const raw: RawTestDocsConfig = {
    configPath,
    requirements: requirements.map((entry, index) =>
      readRequirementSource(entry, `${configPath}: requirements[${index}]`),
    ),
    catalogs: catalogs.map((entry, index) =>
      readCatalog(entry, `${configPath}: catalogs[${index}]`),
    ),
    trace: readTrace(parsed.trace, `${configPath}: trace`),
  };
  const levels = raw.catalogs.map((entry) => entry.catalog.level);
  const duplicated = levels.find((level, index) => levels.indexOf(level) !== index);
  if (duplicated !== undefined) fail(`${configPath}: catalogs`, `duplicate level ${duplicated}`);
  for (const level of raw.trace?.levels ?? []) {
    if (!levels.includes(level)) fail(`${configPath}: trace.levels`, `unknown level ${level}`);
  }
  return raw;
}

// 読み込んだ対象の表（level ごと）を合わせて設定を確定する。
export function resolveTestDocsConfig(
  raw: RawTestDocsConfig,
  indexContents: Map<string, string>,
  t: TestDocsTranslator,
): TestDocsConfig {
  return {
    configPath: raw.configPath,
    requirements: raw.requirements,
    trace: raw.trace,
    catalogs: raw.catalogs.map(({ catalog, overrides }) => {
      const indexContent =
        catalog.indexPath === null ? undefined : indexContents.get(catalog.indexPath);
      const fromIndex =
        catalog.indexPath === null || indexContent === undefined
          ? []
          : readIndexTargets(indexContent, catalog.level, catalog.indexPath, t);
      return { ...catalog, targets: mergeTargets(fromIndex, overrides, catalog.level) };
    }),
  };
}

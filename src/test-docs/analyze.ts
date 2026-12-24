import { compareInFixedLocale } from "../shared/text.js";
import { codeSpans, extractSection, parseTables } from "./markdown.js";
import {
  firstByLabel,
  labelsOf,
  type TestDocsLabel,
  type TestDocsTranslator,
} from "./messages/index.js";
import { matchesTestPath } from "./paths.js";
import { indexRequirementDocuments, populationItems } from "./requirements.js";
import { isRequirementTag, parseRequirementTag, requirementKey, uniqueSorted } from "./tags.js";
import type {
  CatalogConfig,
  Finding,
  ManualCase,
  RequirementDocument,
  RequirementItem,
  RequirementRef,
  TargetConfig,
  TestDocsConfig,
  TestRecord,
} from "./types.js";

// 名前の決まっている段。ほかの `level` は、設定に書いた値のまま示す。
const KNOWN_LEVELS = ["atc", "stc", "etc", "itc", "utc"] as const;

export function isKnownLevel(level: string): level is (typeof KNOWN_LEVELS)[number] {
  return (KNOWN_LEVELS as readonly string[]).includes(level);
}

export function stageLabel(level: string, t: TestDocsTranslator): string {
  return isKnownLevel(level) ? t(`level.${level}`) : level;
}

export interface TermView {
  catalog: CatalogConfig;
  target: TargetConfig;
  outPath: string;
  tests: TestRecord[];
  manualCases: ManualCase[];
  // 前の版の「自動化しないテストのケース」の本文。無ければ null。
  manualSection: string | null;
  // tag と自動化しないケースの「要求」列が指す要求文書の doc id（`relations.verifies`）。
  verifies: string[];
  findings: Finding[];
}

export interface TraceTest {
  level: string;
  label: string;
  isActive: boolean;
  stateLabel: string;
}

export type TraceStatus = "not-started" | "partial" | "satisfied";

export interface TraceRow {
  item: RequirementItem;
  levels: string[];
  tests: TraceTest[];
  status: TraceStatus;
  gaps: string[];
}

export interface TraceReference {
  reference: string;
  test: string;
  kind: "unknown" | "out-of-population";
}

export interface TraceView {
  rows: TraceRow[];
  references: TraceReference[];
  levels: string[];
}

export interface Analysis {
  terms: TermView[];
  trace: TraceView | null;
  findings: Finding[];
}

export interface AnalysisInput {
  config: TestDocsConfig;
  requirementDocuments: RequirementDocument[];
  // level ごとの、レポートを合わせたテスト。
  records: Map<string, TestRecord[]>;
  // 出力先のパスごとの、前の版の内容。
  existing: Map<string, string>;
  t: TestDocsTranslator;
}

export function termOutPath(catalog: CatalogConfig, target: TargetConfig): string {
  const base = target.id.slice(target.id.lastIndexOf(":") + 1);
  return `${catalog.outDir.replace(/\/+$/, "")}/${base}.md`;
}

export function testLabel(test: TestRecord, t: TestDocsTranslator): string {
  return t("test.label", { title: test.title, file: `\`${test.file}\`` });
}

function pathIndex(file: string, testPaths: string[]): number {
  return testPaths.findIndex((testPath) => matchesTestPath(file, testPath));
}

// テストコードの場所の順、ファイル、記載順に並べ、同じ観点（最上位の describe）の行を続ける。
export function orderTests(tests: TestRecord[], testPaths: string[]): TestRecord[] {
  const sorted = [...tests].sort(
    (left, right) =>
      pathIndex(left.file, testPaths) - pathIndex(right.file, testPaths) ||
      compareInFixedLocale(left.file, right.file) ||
      (left.line ?? left.order) - (right.line ?? right.order) ||
      left.order - right.order,
  );
  const groups = new Map<string, TestRecord[]>();
  for (const test of sorted) {
    const key = `${test.file}\u0000${test.describe ?? ""}`;
    const group = groups.get(key);
    if (group) group.push(test);
    else groups.set(key, [test]);
  }
  return [...groups.values()].flat();
}

// 日本語の語は、セルのどこにあってもよい。ほかの言語の語は、補足の文の中の語（`passed` の後の pending
// など）と取り違えないよう、セルの先頭にあるときだけ読む。
function saysResult(cell: string, key: "result.pending" | "result.not-performed"): boolean {
  const [japanese, ...others] = labelsOf(key);
  const text = cell.replace(/`/g, "").trim().toLowerCase();
  return cell.includes(japanese) || others.some((label) => text.startsWith(label));
}

function manualResult(cell: string): ManualCase["result"] {
  if (saysResult(cell, "result.pending")) return "pending";
  if (saysResult(cell, "result.not-performed")) return "not-performed";
  if (/\bfailed\b/.test(cell)) return "failed";
  if (/\bpassed\b/.test(cell)) return "passed";
  return "unknown";
}

// i18n-exempt: セルの中の tag の区切りの記号。
const REQUIREMENT_TAGS = /@req:[^\s`、,]+/g;

// 手で書いた「自動化しないテストのケース」の表を読む。表が無い（`なし` など）ときは空。
export function readManualCases(section: string | null): ManualCase[] {
  if (section === null) return [];
  const table = parseTables(section)[0];
  if (table === undefined) return [];
  const column = (label: string): number =>
    table.header.findIndex((cell) => cell.replace(/`/g, "").includes(label));
  const columnOf = (key: TestDocsLabel): number =>
    labelsOf(key)
      .map(column)
      .find((index) => index >= 0) ?? -1;
  const idColumn = column("case_id");
  const requirementColumn = columnOf("column.requirement");
  const priorityColumn = columnOf("column.priority");
  const resultColumn = columnOf("column.result");
  return table.rows.map((row) => {
    const cell = (index: number): string => (index >= 0 ? (row[index] ?? "") : "");
    const priority = /P\d/.exec(cell(priorityColumn));
    return {
      caseId: codeSpans(cell(idColumn))[0] ?? cell(idColumn),
      requirements: cell(requirementColumn).match(REQUIREMENT_TAGS) ?? [],
      priority: priority ? priority[0] : null,
      result: manualResult(cell(resultColumn)),
    };
  });
}

interface RequirementIndex {
  documents: Map<string, RequirementDocument>;
  items: Map<string, RequirementItem>;
}

function buildRequirementIndex(documents: RequirementDocument[]): RequirementIndex {
  const index: RequirementIndex = {
    documents: indexRequirementDocuments(documents),
    items: new Map(),
  };
  for (const document of documents) {
    for (const item of document.items) index.items.set(requirementKey(item), item);
  }
  return index;
}

type ReferenceKind = "known" | "unknown" | "out-of-population";

function classifyReference(ref: RequirementRef | null, index: RequirementIndex): ReferenceKind {
  if (ref === null) return "unknown";
  const item = index.documents.has(ref.docId) ? index.items.get(requirementKey(ref)) : undefined;
  if (item === undefined) return "unknown";
  return item.population ? "known" : "out-of-population";
}

function requirementTags(test: TestRecord): string[] {
  return test.tags.filter(isRequirementTag);
}

function referenceFindings(
  tags: string[],
  subject: string,
  location: string,
  index: RequirementIndex,
  t: TestDocsTranslator,
): Finding[] {
  return tags.flatMap((tag): Finding[] => {
    const kind = classifyReference(parseRequirementTag(tag), index);
    const detail = t("test.reference", { subject, tag: `\`${tag}\`` });
    if (kind === "unknown") {
      return [
        { kind: "unknown-id", message: `${subject} refers to unknown ID ${tag}`, detail, location },
      ];
    }
    if (kind === "out-of-population") {
      return [
        {
          kind: "out-of-population",
          message: `${subject} refers to ${tag} outside the population`,
          detail,
          location,
        },
      ];
    }
    return [];
  });
}

function termFindings(view: TermView, index: RequirementIndex, t: TestDocsTranslator): Finding[] {
  const location = view.outPath;
  const findings: Finding[] = [];
  for (const test of view.tests) {
    findings.push(
      ...referenceFindings(requirementTags(test), testLabel(test, t), location, index, t),
    );
  }
  for (const manual of view.manualCases) {
    findings.push(
      ...referenceFindings(manual.requirements, `\`${manual.caseId}\``, location, index, t),
    );
  }
  for (const ref of view.target.requirements) {
    if (classifyReference(ref, index) === "unknown") {
      findings.push({
        kind: "unknown-id",
        message: `target ${view.target.id} assigns unknown ID @req:${requirementKey(ref)}`,
        detail: t("test.targetReference", { requirement: `\`${ref.docId} ${ref.itemId}\`` }),
        location: view.catalog.indexPath ?? location,
      });
    }
  }
  if (!view.catalog.traceable) return findings;
  const assigned = new Set(view.target.requirements.map(requirementKey));
  const covered = new Set<string>();
  const collect = (tags: string[], subject: string, isActive: boolean): void => {
    for (const tag of tags) {
      const ref = parseRequirementTag(tag);
      if (ref === null || classifyReference(ref, index) === "unknown") continue;
      const key = requirementKey(ref);
      if (isActive) covered.add(key);
      if (!assigned.has(key)) {
        findings.push({
          kind: "unassigned-in-term",
          message: `${subject} refers to ${tag}, which is not assigned to ${view.target.id}`,
          detail: t("test.reference", { subject, tag: `\`${tag}\`` }),
          location,
        });
      }
    }
  };
  for (const test of view.tests) {
    collect(requirementTags(test), testLabel(test, t), test.state === "active");
  }
  for (const manual of view.manualCases) collect(manual.requirements, `\`${manual.caseId}\``, true);
  for (const key of assigned) {
    if (!covered.has(key)) {
      findings.push({
        kind: "missing-in-term",
        message: `${view.target.id} has no active test or manual case for @req:${key}`,
        detail: `\`${key.replace(":", " ")}\``,
        location,
      });
    }
  }
  return findings;
}

function verifiesOf(view: TermView, index: RequirementIndex): string[] {
  const tags = [
    ...view.tests.flatMap(requirementTags),
    ...view.manualCases.flatMap((manual) => manual.requirements),
  ];
  const ids = tags.flatMap((tag) => {
    const ref = parseRequirementTag(tag);
    if (ref === null || classifyReference(ref, index) === "unknown") return [];
    return [index.documents.get(ref.docId)!.fullId];
  });
  return uniqueSorted(ids);
}

// 前の版の節。設定と違う言語で書かれていても見つける。
export function previousSection(existing: string, title: TestDocsLabel): string | null {
  return firstByLabel(title, (label) => extractSection(existing, label) ?? undefined) ?? null;
}

function buildTermViews(input: AnalysisInput, index: RequirementIndex): TermView[] {
  const views: TermView[] = [];
  for (const catalog of input.config.catalogs) {
    const records = input.records.get(catalog.level) ?? [];
    for (const target of catalog.targets) {
      const outPath = termOutPath(catalog, target);
      const existing = input.existing.get(outPath);
      const manualSection =
        existing === undefined ? null : previousSection(existing, "term.manualCases");
      const tests = orderTests(
        records.filter((record) => pathIndex(record.file, target.testPaths) >= 0),
        target.testPaths,
      );
      const view: TermView = {
        catalog,
        target,
        outPath,
        tests,
        manualCases: readManualCases(manualSection),
        manualSection,
        verifies: [],
        findings: [],
      };
      view.verifies = verifiesOf(view, index);
      view.findings = termFindings(view, index, input.t);
      views.push(view);
    }
  }
  return views;
}

function unmappedFindings(input: AnalysisInput): Finding[] {
  return input.config.catalogs.flatMap((catalog) =>
    (input.records.get(catalog.level) ?? [])
      .filter((record) =>
        catalog.targets.every((target) => pathIndex(record.file, target.testPaths) < 0),
      )
      .map((record): Finding => ({
        kind: "unmapped-test",
        message: `${testLabel(record, input.t)} is not under any test path of the ${catalog.level} targets`,
        detail: testLabel(record, input.t),
        location: catalog.indexPath ?? input.config.configPath,
      })),
  );
}

function stateLabel(isActive: boolean, state: string, t: TestDocsTranslator): string {
  return isActive ? t("state.active") : `\`${state}\``;
}

function traceTestsFor(
  key: string,
  views: TermView[],
  levels: string[],
  t: TestDocsTranslator,
): TraceTest[] {
  const tests: TraceTest[] = [];
  for (const view of views) {
    const level = view.catalog.level;
    if (!levels.includes(level)) continue;
    const refersTo = (tag: string): boolean => {
      const ref = parseRequirementTag(tag);
      return ref !== null && requirementKey(ref) === key;
    };
    for (const test of view.tests) {
      if (!requirementTags(test).some(refersTo)) continue;
      tests.push({
        level,
        label: t("trace.test", {
          level: stageLabel(level, t),
          file: `\`${test.file}\``,
          title: test.title,
        }),
        isActive: test.state === "active",
        stateLabel: stateLabel(test.state === "active", test.state, t),
      });
    }
    for (const manual of view.manualCases) {
      if (!manual.requirements.some(refersTo)) continue;
      tests.push({
        level,
        label: t("trace.manualCase", {
          level: stageLabel(level, t),
          caseId: `\`${manual.caseId}\``,
        }),
        isActive: true,
        stateLabel: t("state.active"),
      });
    }
  }
  return tests;
}

function traceRow(
  item: RequirementItem,
  views: TermView[],
  levels: string[],
  t: TestDocsTranslator,
): TraceRow {
  const key = requirementKey(item);
  const assignedLevels = levels.filter((level) =>
    views.some(
      (view) =>
        view.catalog.level === level &&
        view.target.requirements.some((ref) => requirementKey(ref) === key),
    ),
  );
  const tests = traceTestsFor(key, views, levels, t);
  const gaps: string[] = [];
  if (assignedLevels.length === 0) gaps.push(t("gap.noLevel"));
  if (tests.length === 0) gaps.push(t("gap.noTest"));
  for (const level of assignedLevels) {
    const label = stageLabel(level, t);
    const atLevel = tests.filter((test) => test.level === level);
    if (tests.length > 0 && atLevel.length === 0) {
      gaps.push(t("gap.noTestAtLevel", { level: label }));
    }
    const inactive = atLevel.filter((test) => !test.isActive);
    if (atLevel.length > 0 && inactive.length === atLevel.length) {
      gaps.push(t("gap.inactiveAtLevel", { level: label, state: inactive[0].stateLabel }));
    }
  }
  const status: TraceStatus =
    tests.length === 0 ? "not-started" : gaps.length === 0 ? "satisfied" : "partial";
  return { item, levels: assignedLevels, tests, status, gaps };
}

function traceReferences(
  views: TermView[],
  levels: string[],
  index: RequirementIndex,
  t: TestDocsTranslator,
): TraceReference[] {
  const references: TraceReference[] = [];
  for (const view of views) {
    if (!levels.includes(view.catalog.level)) continue;
    const add = (tags: string[], subject: string): void => {
      for (const tag of tags) {
        const kind = classifyReference(parseRequirementTag(tag), index);
        if (kind === "known") continue;
        references.push({ reference: tag, test: subject, kind });
      }
    };
    const level = stageLabel(view.catalog.level, t);
    for (const test of view.tests) {
      add(requirementTags(test), `${level}: ${testLabel(test, t)}`);
    }
    for (const manual of view.manualCases) {
      add(manual.requirements, `${level}: \`${manual.caseId}\``);
    }
  }
  return references;
}

function traceLevels(config: TestDocsConfig): string[] {
  if (config.trace !== null && config.trace.levels.length > 0) return config.trace.levels;
  return config.catalogs.filter((catalog) => catalog.traceable).map((catalog) => catalog.level);
}

// テストの無い要求: 母集団の要求項目で、どの段にも対応テスト（自動化しないケースを含む）が無いもの。
function untestedFindings(
  documents: RequirementDocument[],
  views: TermView[],
  location: string,
  t: TestDocsTranslator,
): Finding[] {
  const levels = [...new Set(views.map((view) => view.catalog.level))];
  return populationItems(documents)
    .filter((item) => traceTestsFor(requirementKey(item), views, levels, t).length === 0)
    .map((item): Finding => ({
      kind: "untested",
      message: `requirement @req:${requirementKey(item)} has no test`,
      detail: `\`${item.docId} ${item.itemId}\``,
      location,
    }));
}

export function analyzeTestDocs(input: AnalysisInput): Analysis {
  const index = buildRequirementIndex(input.requirementDocuments);
  const terms = buildTermViews(input, index);
  const levels = traceLevels(input.config);
  const trace: TraceView | null =
    input.config.trace === null
      ? null
      : {
          levels,
          rows: populationItems(input.requirementDocuments).map((item) =>
            traceRow(item, terms, levels, input.t),
          ),
          references: traceReferences(terms, levels, index, input.t),
        };
  const findings = [
    ...terms.flatMap((view) => view.findings),
    ...unmappedFindings(input),
    ...untestedFindings(
      input.requirementDocuments,
      terms,
      input.config.trace?.out ?? input.config.configPath,
      input.t,
    ),
  ];
  return { terms, trace, findings };
}

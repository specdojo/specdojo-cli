import { isRecord } from "../../shared/catalog-render.js";
import { load } from "../../shared/yaml.js";
import { configKindOf } from "../config-kind.js";
import { matchesTestPath } from "../paths.js";
import { testDocsTranslator, type TestDocsTranslator } from "../messages/index.js";
import { cbtFail } from "./errors.js";
import { isStage, stageLabel, stageName } from "./stage.js";
import type { CbtReportConfig, CbtRequirementSource, CbtSuite } from "./types.js";

const CONFIG_KEYS = [
  "kind",
  "version",
  "contracts",
  "smoke",
  "documents",
  "requirements",
  "test_files",
  "inventories",
  "suites",
  "manual_records",
  "internal_tests",
  "out_dir",
];
const LEGACY_KEYS = ["catalogs", "trace"];
const REQUIREMENT_KEYS = ["path", "id", "item_pattern"];
const LEGACY_POPULATION_KEYS = ["population", "items"];
const INVENTORY_KEYS = ["path"];
const SUITE_KEYS = ["name", "stage", "frequency", "environments", "runs", "in_scope", "evidence"];

type Mapping = Record<string, unknown>;

function checkKeys(value: Mapping, allowed: readonly string[], prefix: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      cbtFail(`${prefix}${key}`, `unknown key (use ${allowed.join(", ")})`);
    }
  }
}

function mapping(value: unknown, context: string): Mapping {
  if (!isRecord(value)) cbtFail(context, "must be a mapping");
  return value;
}

function optionalText(value: unknown, context: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length === 0) {
    cbtFail(context, "must be a non-empty string");
  }
  return value.trim();
}

function requiredText(value: unknown, context: string): string {
  return optionalText(value, context) ?? cbtFail(context, "is required");
}

// 出力に絶対パスを残さないため、基準のディレクトリからの相対パスだけを受け付ける。
function checkPath(value: string, context: string): string {
  if (/^(?:\/|[A-Za-z]:|~)/.test(value) || value.includes("\\")) {
    cbtFail(context, `must be a relative path with / separators (got ${value})`);
  }
  return value.replace(/^\.\//, "");
}

function requiredPath(value: unknown, context: string): string {
  return checkPath(requiredText(value, context), context);
}

function optionalPath(value: unknown, context: string): string | null {
  const text = optionalText(value, context);
  return text === null ? null : checkPath(text, context);
}

// 置き場のディレクトリ。末尾の `/` をそろえて持つ。
function optionalDirectory(value: unknown, context: string): string | null {
  const text = optionalPath(value, context);
  return text === null ? null : `${text.replace(/\/+$/, "")}/`;
}

function list(value: unknown, context: string): unknown[] {
  if (!Array.isArray(value) || value.length === 0) cbtFail(context, "must be a non-empty list");
  return value;
}

function textList(value: unknown, context: string): string[] {
  return list(value, context).map((entry, index) => requiredText(entry, `${context}[${index}]`));
}

function pathList(value: unknown, context: string): string[] {
  return textList(value, context).map((entry, index) => checkPath(entry, `${context}[${index}]`));
}

function rejectDuplicates(values: readonly string[], context: string, label: string): void {
  const duplicated = values.findIndex((value, index) => values.indexOf(value) !== index);
  if (duplicated >= 0) {
    cbtFail(`${context}[${duplicated}]`, `duplicate ${label} ${values[duplicated]}`);
  }
}

function readRequirement(
  value: unknown,
  context: string,
  t: TestDocsTranslator,
): CbtRequirementSource {
  const source = mapping(value, context);
  for (const key of LEGACY_POPULATION_KEYS) {
    if (source[key] !== undefined) {
      cbtFail(
        `${context}.${key}`,
        `is not used here; write the population in the table of the contracts document (${t("section.population")})`,
      );
    }
  }
  checkKeys(source, REQUIREMENT_KEYS, `${context}.`);
  const itemPattern = optionalText(source.item_pattern, `${context}.item_pattern`);
  if (itemPattern !== null) {
    try {
      new RegExp(itemPattern);
    } catch {
      cbtFail(`${context}.item_pattern`, `invalid regular expression ${itemPattern}`);
    }
  }
  return {
    path: requiredPath(source.path, `${context}.path`),
    id: optionalText(source.id, `${context}.id`),
    itemPattern,
  };
}

function readSuite(value: unknown, context: string): CbtSuite {
  const suite = mapping(value, context);
  checkKeys(suite, SUITE_KEYS, `${context}.`);
  const inScope = suite.in_scope ?? true;
  if (typeof inScope !== "boolean") cbtFail(`${context}.in_scope`, "must be a boolean");
  const evidence = suite.evidence ?? "tests";
  if (evidence !== "tests" && evidence !== "external") {
    cbtFail(`${context}.evidence`, "must be tests or external");
  }
  const stage = requiredText(suite.stage, `${context}.stage`);
  // i18n-exempt: 段と頻度を分ける括弧の記号。
  if (/[（()）]/.test(stage)) {
    cbtFail(`${context}.stage`, "write the part in parentheses as frequency");
  }
  if (evidence === "external" && suite.runs !== undefined) {
    cbtFail(`${context}.runs`, "cannot be used with evidence: external");
  }
  // 実行の記録が要るのは、この run で流すテストの段だけ。
  const needsRuns = inScope && evidence === "tests";
  const environments =
    suite.environments === undefined && !needsRuns
      ? []
      : textList(suite.environments, `${context}.environments`);
  rejectDuplicates(environments, `${context}.environments`, "environment");
  const runs = needsRuns
    ? requiredPath(suite.runs, `${context}.runs`)
    : optionalPath(suite.runs, `${context}.runs`);
  return {
    name: requiredText(suite.name, `${context}.name`),
    stage,
    frequency: optionalText(suite.frequency, `${context}.frequency`),
    environments,
    runs,
    inScope,
    evidence,
  };
}

function readSuites(
  value: unknown,
  context: string,
  smoke: string | null,
  t: TestDocsTranslator,
): CbtSuite[] {
  const suites = list(value, context).map((entry, index) =>
    readSuite(entry, `${context}[${index}]`),
  );
  const names = suites.map((suite) => suite.name);
  rejectDuplicates(names, context, "suite name");
  // 契約の行は、段と頻度が同じ suites に 1 つだけ結ぶ。
  rejectDuplicates(
    suites.map((suite) => stageLabel(suite.stage, suite.frequency, t)),
    context,
    "stage and frequency",
  );
  const smokeSuite = suites.findIndex((suite) => isStage(suite.stage, "stage.smoke"));
  if (smokeSuite >= 0 && smoke === null) {
    cbtFail(
      `${context}[${smokeSuite}].stage`,
      `stage ${stageName(suites[smokeSuite].stage, t)} needs smoke in the config`,
    );
  }
  return suites;
}

// CBT 向けの設定（`kind: cbt-report`、`version: 1`）を読む。誤りは直すキーを示して止める。
export function parseCbtReportConfig(
  text: string,
  configPath: string,
  t: TestDocsTranslator = testDocsTranslator(),
): CbtReportConfig {
  let parsed: unknown;
  try {
    parsed = load(text);
  } catch (error) {
    cbtFail(configPath, `invalid YAML: ${error instanceof Error ? error.message : String(error)}`);
  }
  const config = mapping(parsed, configPath);
  if (configKindOf(config, configPath) !== "cbt-report") {
    cbtFail(`${configPath}: kind`, "must be cbt-report");
  }
  const at = (key: string): string => `${configPath}: ${key}`;
  for (const key of LEGACY_KEYS) {
    if (config[key] !== undefined) {
      cbtFail(
        at(key),
        "belongs to the legacy config; do not mix it with kind: cbt-report (use a separate file)",
      );
    }
  }
  checkKeys(config, CONFIG_KEYS, `${configPath}: `);
  const smoke = optionalPath(config.smoke, at("smoke"));
  const requirements = config.requirements ?? [];
  if (!Array.isArray(requirements)) cbtFail(at("requirements"), "must be a list");
  const manualRecords = optionalDirectory(config.manual_records, at("manual_records"));
  const internalTests = optionalDirectory(config.internal_tests, at("internal_tests"));
  if (
    manualRecords !== null &&
    internalTests !== null &&
    (matchesTestPath(manualRecords, internalTests) || matchesTestPath(internalTests, manualRecords))
  ) {
    cbtFail(at("internal_tests"), `overlaps manual_records ${manualRecords}`);
  }
  const inventories = list(config.inventories, at("inventories")).map((entry, index) => {
    const context = `${at("inventories")}[${index}]`;
    const inventory = mapping(entry, context);
    checkKeys(inventory, INVENTORY_KEYS, `${context}.`);
    return requiredPath(inventory.path, `${context}.path`);
  });
  rejectDuplicates(inventories, at("inventories"), "inventory");
  return {
    configPath,
    contracts: requiredPath(config.contracts, at("contracts")),
    smoke,
    documents: pathList(config.documents, at("documents")),
    requirements: requirements.map((entry, index) =>
      readRequirement(entry, `${at("requirements")}[${index}]`, t),
    ),
    testFiles: pathList(config.test_files, at("test_files")),
    inventories,
    suites: readSuites(config.suites, at("suites"), smoke, t),
    manualRecords,
    internalTests,
    outDir: requiredPath(config.out_dir, at("out_dir")),
  };
}

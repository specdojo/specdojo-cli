import { isRecord } from "../shared/catalog-render.js";
import { load } from "../shared/yaml.js";
import { readRequirementSource } from "../test-docs/config.js";
import type { TraceTranslator } from "./messages/index.js";
import type {
  OutOfScope,
  SpecSource,
  SpecTraceConfig,
  SpecTraceDocumentStatus,
} from "./specs-types.js";

const DOCUMENT_STATUSES: readonly SpecTraceDocumentStatus[] = ["draft", "ready", "deprecated"];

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

function readStatus(value: unknown, context: string): SpecTraceDocumentStatus {
  const text = optionalString(value, context) ?? "draft";
  const status = DOCUMENT_STATUSES.find((entry) => entry === text);
  if (status === undefined) fail(context, `must be one of ${DOCUMENT_STATUSES.join(", ")}`);
  return status;
}

function readOutOfScope(value: unknown, context: string): OutOfScope[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(context, "must be a list of target and reason");
  return value.map((entry: unknown, index) => {
    const at = `${context}[${index}]`;
    if (!isRecord(entry)) fail(at, "must be a mapping of target and reason");
    return {
      target: requiredString(entry.target, `${at}.target`),
      reason: requiredString(entry.reason, `${at}.reason`),
    };
  });
}

function readSpecSource(value: unknown, context: string): SpecSource {
  if (typeof value === "string") return { path: requiredString(value, context), idPattern: null };
  if (!isRecord(value)) fail(context, "must be a path or a mapping");
  const idPattern = optionalString(value.id_pattern, `${context}.id_pattern`);
  if (idPattern !== null) {
    try {
      new RegExp(idPattern);
    } catch (error) {
      throw new Error(`${context}.id_pattern: invalid regular expression ${idPattern}`, {
        cause: error,
      });
    }
  }
  return { path: requiredString(value.path, `${context}.path`), idPattern };
}

// 要求→仕様のトレースの生成の設定（YAML）を読む。設定の中のパスは現在のディレクトリからの相対パス。
export function parseSpecTraceConfig(
  text: string,
  configPath: string,
  t: TraceTranslator,
): SpecTraceConfig {
  let parsed: unknown;
  try {
    parsed = load(text);
  } catch (error) {
    throw new Error(`${configPath}: invalid YAML`, { cause: error });
  }
  if (!isRecord(parsed)) fail(configPath, "must be a mapping");
  const { requirements, specs } = parsed;
  if (!Array.isArray(requirements) || requirements.length === 0) {
    fail(`${configPath}: requirements`, "must be a non-empty list");
  }
  if (!Array.isArray(specs) || specs.length === 0) {
    fail(`${configPath}: specs`, "must be a non-empty list");
  }
  return {
    configPath,
    requirements: requirements.map((entry, index) =>
      readRequirementSource(entry, `${configPath}: requirements[${index}]`),
    ),
    specs: specs.map((entry, index) => readSpecSource(entry, `${configPath}: specs[${index}]`)),
    out: requiredString(parsed.out, `${configPath}: out`),
    id: optionalString(parsed.id, `${configPath}: id`) ?? "trc-requirements-to-specs",
    title: optionalString(parsed.title, `${configPath}: title`) ?? t("specs.title"),
    status: readStatus(parsed.status, `${configPath}: status`),
    purpose: optionalString(parsed.purpose, `${configPath}: purpose`)?.trim() || null,
    outOfScope: readOutOfScope(parsed.out_of_scope, `${configPath}: out_of_scope`),
    basedOn: stringList(parsed.based_on, `${configPath}: based_on`),
    context: pairList(parsed.context, `${configPath}: context`),
  };
}

import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { load } from "../shared/yaml.js";
import { validateSectionBody } from "./section.js";
import { VALID_COMMIT_TYPES, VALID_DIFFICULTIES, VALID_PRIORITIES, VALID_TYPES } from "./item.js";

export type RegisterBatchKind = "add" | "update";

export type RegisterBatchSection = { name: string; content: string };

// `--batch` の項目を、commander の単体指定と同じキー名（camelCase）へ写した値。
export type RegisterBatchItem = Record<string, unknown> & {
  sectionContents?: RegisterBatchSection[];
};

const STRING_KEYS = [
  "title",
  "description",
  "topic",
  "owner",
  "due",
  "start_on",
  "track",
  "approach",
  "target_path",
  "target_rulebook",
  "commit_scope",
  "conclusion",
] as const;
const LIST_KEYS = ["domain", "target", "source", "from", "depends_on", "input"] as const;

const stringList = { type: "array", items: { type: "string", minLength: 1 }, minItems: 1 };

function itemSchema(kind: RegisterBatchKind): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    id: { type: "string", pattern: "^PJR-[A-Z0-9]{4}$" },
    priority: { enum: [...VALID_PRIORITIES] },
    difficulty:
      kind === "add" ? { enum: [...VALID_DIFFICULTIES] } : { enum: [...VALID_DIFFICULTIES, "-"] },
    commit_type:
      kind === "add" ? { enum: [...VALID_COMMIT_TYPES] } : { enum: [...VALID_COMMIT_TYPES, "-"] },
    read_only: { type: "boolean" },
    sections: { type: "object", additionalProperties: { type: "string" } },
  };
  for (const key of STRING_KEYS) properties[key] = { type: "string", minLength: 1 };
  for (const key of LIST_KEYS) properties[key] = stringList;
  if (kind === "add") {
    properties.type = { enum: [...VALID_TYPES] };
  } else {
    properties.block_reason = { type: "string", minLength: 1 };
    properties.autopilot = { enum: ["approved", "-"] };
    const columnProperties = {
      title: { type: "string", minLength: 1 },
      owner: { type: "string", minLength: 1 },
      status: { type: "string", minLength: 1 },
      memo: { type: "string", minLength: 1 },
    };
    properties.appends = { type: "object", additionalProperties: { type: "string" } };
    properties.work_rows = {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["no"],
        properties: {
          no: { anyOf: [{ type: "string", minLength: 1 }, { type: "integer" }] },
          ...columnProperties,
        },
      },
    };
    properties.work_adds = {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title"],
        properties: columnProperties,
      },
    };
  }
  return {
    type: "object",
    additionalProperties: false,
    required: kind === "add" ? ["type", "title"] : ["id"],
    properties,
  };
}

export function registerBatchSchema(kind: RegisterBatchKind): Record<string, unknown> {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    required: ["items"],
    properties: { items: { type: "array", minItems: 1, items: itemSchema(kind) } },
  };
}

const Ajv2020 = Ajv2020Module.default;
const validators = new Map<RegisterBatchKind, ValidateFunction>();

function validatorFor(kind: RegisterBatchKind): ValidateFunction {
  let validate = validators.get(kind);
  if (!validate) {
    validate = new Ajv2020({ allErrors: true, strict: true }).compile(registerBatchSchema(kind));
    validators.set(kind, validate);
  }
  return validate;
}

// YAML 1.1 は `2026-12-10` を Date にするため、日付は文字列へ戻してから検査する。
function normalizeDates(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (Array.isArray(value)) return value.map(normalizeDates);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, normalizeDates(v)]));
  }
  return value;
}

// YAML 1.1 は引用符の無いキー `no` を真偽値と読み、キーの名前を "false" にする。行番号のキーへ戻す。
// 両方のキーがある行は、どちらの番号か決められないため、そのまま schema の検査で落とす。
function restoreRowNumberKeys(data: unknown): void {
  const items = (data as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items)) return;
  for (const item of items as ({ work_rows?: unknown } | null)[]) {
    if (!Array.isArray(item?.work_rows)) continue;
    item.work_rows = item.work_rows.map((row: unknown) => {
      if (typeof row !== "object" || row === null || !("false" in row) || "no" in row) return row;
      const { false: no, ...rest } = row as Record<string, unknown>;
      return { no, ...rest };
    });
  }
}

function camelCase(key: string): string {
  return key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

/**
 * `--batch` の YAML を読み、schema で検査して項目ごとの指定へ変換する。
 * 不備があれば、どの項目も書かずに全件分の不備をまとめて投げる。
 */
export function loadRegisterBatch(
  kind: RegisterBatchKind,
  file: string,
  baseDirectory: string,
): RegisterBatchItem[] {
  const resolved = resolve(baseDirectory, file);
  let source: string;
  try {
    source = readFileSync(resolved, "utf8");
  } catch (error) {
    throw new Error(`Cannot read batch file: ${file} (resolved to ${resolved})`, { cause: error });
  }
  let data: unknown;
  try {
    data = normalizeDates(load(source));
    restoreRowNumberKeys(data);
  } catch (error) {
    throw new Error(`Invalid YAML in batch file ${file}: ${(error as Error).message}`, {
      cause: error,
    });
  }
  const validate = validatorFor(kind);
  if (!validate(data)) {
    const problems = (validate.errors ?? []).map(
      (error) => `  ${error.instancePath || "/"} ${error.message ?? "is invalid"}`,
    );
    throw new Error(
      `Batch file ${file} does not match the register ${kind} schema:\n${problems.join("\n")}`,
    );
  }
  const { items } = data as { items: Record<string, unknown>[] };
  return items.map((raw, index) => {
    const item: RegisterBatchItem = {};
    for (const [key, value] of Object.entries(raw)) {
      if (key === "sections" || key === "appends" || key === "work_rows" || key === "work_adds") {
        continue;
      }
      item[camelCase(key)] = value;
    }
    const appends = (raw.appends ?? {}) as Record<string, string>;
    const appendContents = Object.entries(appends).map(([name, content]) => {
      if (name.trim() === "") throw new Error(`Batch item ${index + 1}: appends name is empty`);
      try {
        validateSectionBody(content, `batch item ${index + 1} appends "${name}"`);
      } catch (error) {
        throw new Error(`Batch file ${file}: ${(error as Error).message}`, { cause: error });
      }
      return { name: name.trim(), content };
    });
    if (appendContents.length > 0) item.appendContents = appendContents;
    const workRows = (raw.work_rows ?? []) as (Record<string, unknown> & { no: string | number })[];
    const workAdds = (raw.work_adds ?? []) as Record<string, string>[];
    if (workRows.length > 0 || workAdds.length > 0) {
      item.workEdit = {
        rows: workRows.map((row) => ({ ...row, no: String(row.no) })),
        adds: workAdds,
      };
    }
    const sections = (raw.sections ?? {}) as Record<string, string>;
    const contents = Object.entries(sections).map(([name, content]) => {
      if (name.trim() === "") throw new Error(`Batch item ${index + 1}: section name is empty`);
      try {
        validateSectionBody(content, `batch item ${index + 1} section "${name}"`);
      } catch (error) {
        throw new Error(`Batch file ${file}: ${(error as Error).message}`, { cause: error });
      }
      return { name: name.trim(), content };
    });
    if (contents.length > 0) item.sectionContents = contents;
    return item;
  });
}

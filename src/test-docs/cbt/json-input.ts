import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv";
import { specdojoPackageRootDir } from "../../shared/package-paths.js";
import { load } from "../../shared/yaml.js";
import { cbtFail } from "./errors.js";

const Ajv2020 = Ajv2020Module.default;
const SCHEMA_DIRECTORY = ["docs", "specdojo", "schemas", "v1"];
const MAX_SHOWN_ERRORS = 10;

const validators = new Map<string, ValidateFunction>();

function validatorOf(schemaName: string): ValidateFunction {
  const cached = validators.get(schemaName);
  if (cached) return cached;
  const schemaPath = join(specdojoPackageRootDir(), ...SCHEMA_DIRECTORY, schemaName);
  const schema = load(readFileSync(schemaPath, "utf8")) as object;
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
  validators.set(schemaName, validate);
  return validate;
}

// `/tests/3/file` を `tests[3].file` にする。
function jsonLocation(pointer: string): string {
  return pointer
    .replace(/\/(\d+)(?=\/|$)/g, "[$1]")
    .replace(/\//g, ".")
    .replace(/^\./, "");
}

function errorText(error: ErrorObject): string {
  const params = error.params as Record<string, unknown>;
  const detail = params.additionalProperty ?? params.allowedValue ?? params.allowedValues;
  const location = jsonLocation(error.instancePath);
  const prefix = location.length > 0 ? `${location} ` : "";
  const suffix = detail === undefined ? "" : ` (${JSON.stringify(detail)})`;
  return `${prefix}${error.message ?? "is invalid"}${suffix}`;
}

// JSON の入力を schema で検査して返す。合わなければ、直す場所を示して止める。
export function parseJsonInput(text: string, path: string, schemaName: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    cbtFail(path, `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const validate = validatorOf(schemaName);
  if (!validate(parsed)) {
    const errors = (validate.errors ?? []).map(errorText);
    const shown = errors.slice(0, MAX_SHOWN_ERRORS).join("; ");
    const rest = errors.length - MAX_SHOWN_ERRORS;
    cbtFail(path, `does not match ${schemaName}: ${shown}${rest > 0 ? `; and ${rest} more` : ""}`);
  }
  return parsed;
}

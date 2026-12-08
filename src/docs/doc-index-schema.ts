import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import { load } from "../shared/yaml.js";

const Ajv2020 = Ajv2020Module.default;
const SCHEMA_RELATIVE_PATH = ["docs", "specdojo", "schemas", "v1", "doc-index.schema.yaml"];

let cachedValidator: ValidateFunction | undefined;

function docIndexValidator(): ValidateFunction {
  if (cachedValidator) return cachedValidator;
  const schemaPath = join(specdojoPackageRootDir(), ...SCHEMA_RELATIVE_PATH);
  const schema = load(readFileSync(schemaPath, "utf8")) as object;
  cachedValidator = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
  return cachedValidator;
}

/** Returns the schema violations of a doc-index value; an empty list means it is valid. */
export function docIndexSchemaErrors(value: unknown): string[] {
  const validate = docIndexValidator();
  if (validate(value)) return [];
  return (validate.errors ?? []).map(
    (error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`,
  );
}

/** Throws before anything is written when the index does not match doc-index.schema.yaml. */
export function assertDocIndexSchema(value: unknown, outputPath: string): void {
  const errors = docIndexSchemaErrors(value);
  if (errors.length === 0) return;
  throw new Error(
    `doc-index does not match doc-index.schema.yaml (not written: ${outputPath}): ${errors.join("; ")}`,
  );
}

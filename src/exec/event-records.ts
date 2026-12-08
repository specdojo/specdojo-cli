// exec のイベント（`<execution_path>/exec/events/**/*.json`）を exec-event.schema.yaml と置き場・
// ファイル名の規則で検査する（PJR-FDSH・PJR-G2CC）。`exec validate --records-only` が作業ツリーと commit の tree の両方で使う。
import { readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv";
import { specdojoCliPackageRootDir } from "../shared/package-paths.js";
import { load } from "../shared/yaml.js";
import { readEventFilesFromDirectory } from "./events.js";
import { classifyEventPath, eventFilePrefix, eventTaskDirectoryName } from "./event-paths.js";
import { listFilesRecursive } from "./shared.js";
import type { ExecEventV1 } from "./types.js";
import type { RecordLayoutIssue } from "./validate-records.js";

export const EXEC_EVENT_SCHEMA_PATH = path.join(
  "docs",
  "specdojo",
  "schemas",
  "v1",
  "exec-event.schema.yaml",
);

/** Directory of exec events relative to the execution path. */
export const EXEC_EVENTS_SUBDIRECTORY = path.join("exec", "events");

// 4 桁の乱数は乱数を広げる前（〜2026-09）のファイル名で、v1 の間は読み替えとして通す。
// 昔の置き場（`_<4 桁>`）と、そこから移したタスクのディレクトリ（`Z-<4 桁>`）の両方に現れる。
const SHORT_RANDOM_SUFFIX = /(?:_|Z-)[0-9a-f]{4}(?:-[1-9][0-9]*)?\.json$/u;

const Ajv2020 = Ajv2020Module.default;
let cachedValidator: ValidateFunction | undefined;

function eventValidator(): ValidateFunction {
  if (!cachedValidator) {
    const schemaPath = path.join(specdojoCliPackageRootDir(), EXEC_EVENT_SCHEMA_PATH);
    const schema = load(readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
    cachedValidator = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
  }
  return cachedValidator;
}

function formatSchemaErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
    .join("; ");
}

/**
 * Checks one event file. `reportPath` is the repository-relative path used in issues;
 * `eventsRelativePath` is the path below `exec/events/` (defaults to the base name, which
 * checks the legacy flat layout). New events live in `<task>/<UTC>-<rand>[-<n>].json`; legacy
 * events in `<UTC>_<by>_<task>_<type>_<rand>[-<n>].json` directly below `exec/events/` pass too.
 */
export function checkExecEventRecord(
  reportPath: string,
  content: string,
  eventsRelativePath: string = path.posix.basename(reportPath),
): RecordLayoutIssue[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    return [
      {
        path: reportPath,
        reason: "invalid-event",
        message: `event file is not valid JSON: ${(error as Error).message}`,
      },
    ];
  }
  const validate = eventValidator();
  if (!validate(parsed)) {
    return [
      {
        path: reportPath,
        reason: "invalid-event",
        message: `event does not match exec-event.schema.yaml: ${formatSchemaErrors(validate.errors)}`,
      },
    ];
  }
  const event = parsed as ExecEventV1;
  if (!classifyEventPath(eventsRelativePath, event)) {
    const expected = `${eventTaskDirectoryName(event.task_id)}/${eventFilePrefix(event)}`;
    return [
      {
        path: reportPath,
        reason: "event-filename",
        message: `event file must be exec/events/${expected}<8 hex>[-<n>].json for its task_id and ts`,
      },
    ];
  }
  return [];
}

/** Checks every `*.json` event under the execution path in the working tree. Read-only. */
export function validateExecEventRecords(options: {
  executionPath: string;
  repoRoot: string;
}): RecordLayoutIssue[] {
  const directory = path.join(options.executionPath, EXEC_EVENTS_SUBDIRECTORY);
  const files = listFilesRecursive(directory)
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .sort();
  return files.flatMap((file) =>
    checkExecEventRecord(
      path.relative(options.repoRoot, file).replaceAll("\\", "/"),
      readFileSync(file, "utf8"),
      path.relative(directory, file).replaceAll("\\", "/"),
    ),
  );
}

export type LegacyEventReading =
  "cancel-from-in-flight" | "short-random-suffix" | "flat-events-directory";

/**
 * Events that `v: 1` readers still accept only through a legacy reading. A migration to a new
 * event version must convert these or keep reading them (record event versioning guide).
 */
export function listLegacyEventReadings(
  eventsDirectory: string,
): { path: string; reading: LegacyEventReading }[] {
  const found: { path: string; reading: LegacyEventReading }[] = [];
  const states = new Map<string, "todo" | "doing" | "blocked" | "done" | "cancelled">();
  for (const { path: file, event } of readEventFilesFromDirectory(eventsDirectory)) {
    if (SHORT_RANDOM_SUFFIX.test(path.basename(file))) {
      found.push({ path: file, reading: "short-random-suffix" });
    }
    if (path.dirname(path.resolve(file)) === path.resolve(eventsDirectory)) {
      found.push({ path: file, reading: "flat-events-directory" });
    }
    const state = states.get(event.task_id) ?? "todo";
    let next = state;
    if (event.type === "claim" || event.type === "unblock") next = "doing";
    else if (event.type === "block") next = "blocked";
    else if (event.type === "complete") next = "done";
    else if (event.type === "reopen" && state === "done") next = "todo";
    else if (event.type === "release" && (state === "doing" || state === "blocked")) next = "todo";
    else if (event.type === "cancel") {
      if (state === "doing" || state === "blocked") {
        found.push({ path: file, reading: "cancel-from-in-flight" });
        next = "todo";
      } else next = "cancelled";
    }
    states.set(event.task_id, next);
  }
  return found;
}

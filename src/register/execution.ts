import { existsSync, readFileSync } from "node:fs";
import type { RegisterPaths } from "./command-types.js";
import { registerDependencyBlockReason } from "./dependency.js";
import {
  isKnownRegisterEventField,
  readStoredRegisterEventsFromContent,
  registerEventFilePath,
} from "./events.js";
import { CELL_NONE, CELL_TODO, type PjrItem } from "./item.js";

/** Execution must understand every active field, even though ordinary reads are tolerant. */
export function registerUnknownFieldBlockReason(
  paths: RegisterPaths,
  item: PjrItem,
): string | undefined {
  const path = registerEventFilePath(paths.projectRegisterPath, item.id);
  if (!existsSync(path)) return undefined;
  // Read afresh, including fields omitted from the display model. File order is the append order;
  // checking every historical value would keep blocking a field that was subsequently removed.
  const latest = new Map<string, string>();
  for (const event of readStoredRegisterEventsFromContent(readFileSync(path, "utf8"), path)) {
    for (const change of event.changes) {
      if (!isKnownRegisterEventField(change.field)) latest.set(change.field, change.to);
    }
  }
  const fields = [...latest]
    .filter(([, value]) => !["", CELL_NONE, CELL_TODO].includes(value.trim()))
    .map(([field]) => JSON.stringify(field))
    .sort();
  if (fields.length === 0) return undefined;
  return (
    `Cannot execute register item ${item.id}: unknown register event fields ${fields.join(", ")} ` +
    `in ${path}. Update SpecDojo with \`npm install --save-dev specdojo@latest\` ` +
    "(global installation: `npm install -g specdojo@latest`) and retry with a version that recognizes these fields."
  );
}

/** Shared by selection and the recheck immediately before starting or resuming an item. */
export function registerExecutionBlockReason(
  paths: RegisterPaths,
  item: PjrItem,
): string | undefined {
  return registerUnknownFieldBlockReason(paths, item) ?? registerDependencyBlockReason(paths, item);
}

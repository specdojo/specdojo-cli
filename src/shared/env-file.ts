import { readFileSync, statSync } from "node:fs";

// SpecDojo does not load `.env`. The file is ignored by Git and sits in the working tree, so an
// agent can write one in a task worktree without any check seeing it; loading it would hand its
// values to every process started there later (agents, parent validations, hooks). Only `doctor`
// looks at the file, to name the variables that earlier versions loaded.

// A quoted value may span lines. It is matched as a whole, so that a line inside it is not taken
// for a name.
const ENTRY =
  /^\s*(?:export\s+)?([\w.-]+)(?:[ \t]*=|:[ \t])[ \t]*(?:'(?:\\'|[^'])*'|"(?:\\"|[^"])*"|`(?:\\`|[^`])*`|[^\r\n]*)[ \t]*(?:#[^\r\n]*)?$/gmu;

/**
 * Names of the variables written in the file at `path`, each once and in order. Values are neither
 * returned nor put into the environment. Empty when there is no readable file.
 */
export function envFileNames(path: string): string[] {
  let text: string;
  try {
    if (!statSync(path).isFile()) return [];
    text = readFileSync(path, "utf8");
  } catch {
    return [];
  }
  return [...new Set([...text.matchAll(ENTRY)].map((match) => match[1] ?? ""))];
}

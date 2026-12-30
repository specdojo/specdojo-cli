import { lstatSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gitResult, worktreeStatusPaths } from "../shared/git.js";
import {
  hasPrivateRepos,
  maskPrivateRepoValue,
  privateContentLines,
  refreshPrivateRepoContent,
  uncheckedPrivateFiles,
} from "../shared/private-repos.js";
import { appendRecordLog } from "../shared/record-paths.js";

// 記録は書くときに省いている。ここでは、agent が直接書いた個票や、書いた後に手が入った記録を、
// commit の前にもう一度照合する。成果物は公開のために作ることがあるため、止めずに知らせる。

const TICKET = /^pjr-(?!index\.md$).+\.md$/u;

function headLines(worktreePath: string, path: string): Set<string> {
  const head = gitResult(worktreePath, ["show", `HEAD:${path}`]);
  return new Set(
    head.status === 0 && typeof head.stdout === "string" ? head.stdout.split("\n") : [],
  );
}

function readText(path: string): string | undefined {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return undefined;
  const content = readFileSync(path);
  return content.includes(0) ? undefined : content.toString("utf8");
}

/** Locations (`<path>` or `<path>:<line>`) of the added content that quotes a private repository. */
function quotedLocations(worktreePath: string, path: string): string[] {
  const text = readText(join(worktreePath, path));
  if (text === undefined) return [];
  if (path.endsWith(".json")) {
    try {
      // 記録と同じ決まりで見る。パスやコマンドの値は、偶然の一致で止めない。
      const value: unknown = JSON.parse(text);
      return isDeepStrictEqual(maskPrivateRepoValue(value), value) ? [] : [path];
    } catch {
      // 壊れた JSON は、文として照合する。
    }
  }
  const lines = text.split("\n");
  const hits = privateContentLines(text);
  if (hits.length === 0) return [];
  const existing = headLines(worktreePath, path);
  return hits.filter((line) => !existing.has(lines[line - 1])).map((line) => `${path}:${line}`);
}

/**
 * Stops before a commit when a run record or a register ticket quotes a repository declared
 * `private`, and warns about what text matching cannot decide: other changed files, files of the
 * private repository that could not be read, and content that is not a literal quote.
 */
export function assertNoPrivateRepoContent(params: {
  worktreePath: string;
  executionRel: string;
  logPath?: string;
}): void {
  if (!hasPrivateRepos()) return;
  const { worktreePath, executionRel, logPath } = params;
  refreshPrivateRepoContent();
  const blocked: string[] = [];
  const warned: string[] = [];
  for (const path of worktreeStatusPaths(worktreePath)) {
    // plan は公開の登録簿とカタログから runner が作り、agent は変えられない。
    if (path.startsWith(`${executionRel}/`) && basename(path) === "plan.md") continue;
    const isRecord = path.startsWith(`${executionRel}/`) || TICKET.test(basename(path));
    (isRecord ? blocked : warned).push(...quotedLocations(worktreePath, path));
  }
  const unchecked = uncheckedPrivateFiles();
  const list = (items: readonly string[]): string => items.map((item) => `  ${item}\n`).join("");
  const warning = [
    "private-content: a declared private repository was matched as text only; images, summaries " +
      "and rewordings are not detected. Review the changed files before you publish them.\n",
    ...(warned.length > 0
      ? [`private-content: changed files quote a private repository:\n${list(warned)}`]
      : []),
    ...(unchecked.length > 0
      ? [`private-content: ${unchecked.length} private files could not be read for matching\n`]
      : []),
    ...(blocked.length > 0
      ? [
          `private-content: integration blocked; records quote a private repository:\n${list(blocked)}`,
        ]
      : []),
  ].join("");
  process.stdout.write(warning);
  if (logPath) appendRecordLog(logPath, warning);
  if (blocked.length === 0) return;
  throw new Error(
    `private-content: run records or the ticket quote a private repository; remove the quotes and resume: ${blocked.join(", ")}`,
  );
}

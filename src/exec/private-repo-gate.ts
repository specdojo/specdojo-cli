import { lstatSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gitResult, worktreeStatusPaths } from "../shared/git.js";
import {
  fragmentsInText,
  hasPrivateRepos,
  privateContentFragments,
  privateContentLines,
  privateContentQuotes,
  privateRecordTexts,
  refreshPrivateRepoContent,
  uncheckedPrivateFiles,
} from "../shared/private-repos.js";
import { appendRecordLog } from "../shared/record-paths.js";

// 記録は書くときに省いている。ここでは、agent が直接書いた個票や、書いた後に手が入った記録を、
// commit の前にもう一度照合する。成果物は公開のために作ることがあるため、止めずに知らせる。

const TICKET = /^pjr-(?!index\.md$).+\.md$/u;

/** Text of a changed file to match. `existing` is set when the lines can be located. */
type ChangedText = { path: string; isRecord: boolean; text: string; existing?: Set<string> };

/** `fragments` are words of the private repository: show them, but never record them. */
type Quote = { isRecord: boolean; location: string; fragments: string[] };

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

/** The texts of a changed file that have words in common with a private repository. */
function changedTexts(worktreePath: string, path: string, isRecord: boolean): ChangedText[] {
  const text = readText(join(worktreePath, path));
  if (text === undefined) return [];
  if (path.endsWith(".json")) {
    try {
      // 記録と同じ決まりで見る。パスやコマンドの値は、偶然の一致で止めない。
      const value: unknown = JSON.parse(text);
      return privateRecordTexts(value).map((entry) => ({ path, isRecord, text: entry }));
    } catch {
      // 壊れた JSON は、文として照合する。
    }
  }
  if (privateContentLines(text).length === 0) return [];
  return [{ path, isRecord, text, existing: headLines(worktreePath, path) }];
}

/** Locations (`<path>` or `<path>:<line>`) of the added content that quotes a private repository. */
function findQuotes(texts: readonly ChangedText[], publicFragments: ReadonlySet<string>): Quote[] {
  return texts.flatMap(({ path, isRecord, text, existing }) => {
    const lines = text.split("\n");
    return privateContentQuotes(text, publicFragments)
      .filter(({ line }) => !existing?.has(lines[line - 1]))
      .map(({ line, fragments }) => ({
        isRecord,
        location: existing ? `${path}:${line}` : path,
        fragments,
      }));
  });
}

function gitText(cwd: string, args: string[]): string | undefined {
  const result = gitResult(cwd, args);
  return result.status === 0 && typeof result.stdout === "string" ? result.stdout : undefined;
}

/**
 * The fragments that the public files already had before the run: the tracked text of the project
 * repository at the point where the task left the integration target. The commits of the run itself
 * are not read, because a deliverable among them may quote the private repository. When the files
 * cannot be read, nothing counts as public, so the quotes stop the commit.
 */
function publicFragmentsBeforeRun(
  worktreePath: string,
  integrationRoot: string,
  fragments: ReadonlySet<string>,
): Set<string> {
  const target = gitText(integrationRoot, ["rev-parse", "--verify", "HEAD^{commit}"])?.trim();
  const base = target && gitText(worktreePath, ["merge-base", "HEAD", target])?.trim();
  if (!base) return new Set();
  const content = gitText(worktreePath, [
    "grep",
    "--no-color",
    "--no-line-number",
    "--no-column",
    "--no-textconv",
    "--no-recurse-submodules",
    "-I",
    "-h",
    "-e",
    "",
    base,
  ]);
  return fragmentsInText(content ?? "", fragments);
}

// 端末の制御文字は、そのまま出さない。
function displayFragment(fragment: string): string {
  return `"${fragment.replace(/\p{C}/gu, "?")}"`;
}

/**
 * Stops before a commit when a run record or a register ticket quotes a repository declared
 * `private`, and warns about what text matching cannot decide: other changed files, files of the
 * private repository that could not be read, and content that is not a literal quote. Words that
 * the public files already had before the run are not quotes.
 *
 * The matched words go only to an interactive terminal, never to a log, a record or the error.
 */
export function assertNoPrivateRepoContent(params: {
  worktreePath: string;
  /** Checkout of the integration target; the same as `worktreePath` for a run in place. */
  integrationRoot: string;
  executionRel: string;
  logPath?: string;
}): void {
  if (!hasPrivateRepos()) return;
  const { worktreePath, integrationRoot, executionRel, logPath } = params;
  refreshPrivateRepoContent();
  const texts: ChangedText[] = [];
  for (const path of worktreeStatusPaths(worktreePath)) {
    // plan は公開の登録簿とカタログから runner が作り、agent は変えられない。
    if (path.startsWith(`${executionRel}/`) && basename(path) === "plan.md") continue;
    const isRecord = path.startsWith(`${executionRel}/`) || TICKET.test(basename(path));
    texts.push(...changedTexts(worktreePath, path, isRecord));
  }
  let quotes = findQuotes(texts, new Set());
  // 公開側の全文を読むのは、一致があったときだけにする。
  if (quotes.length > 0) {
    const fragments = new Set<string>();
    for (const { text } of texts)
      for (const fragment of privateContentFragments(text)) fragments.add(fragment);
    quotes = findQuotes(texts, publicFragmentsBeforeRun(worktreePath, integrationRoot, fragments));
  }
  const locations = (isRecord: boolean): string[] => [
    ...new Set(
      quotes.filter((quote) => quote.isRecord === isRecord).map(({ location }) => location),
    ),
  ];
  const blocked = locations(true);
  const warned = locations(false);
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
          "private-content: the matched words are shown only in an interactive terminal\n",
        ]
      : []),
  ].join("");
  process.stdout.write(warning);
  if (logPath) appendRecordLog(logPath, warning);
  if (blocked.length === 0) return;
  if (process.stdout.isTTY) {
    const shown = quotes
      .filter((quote) => quote.isRecord)
      .map(
        ({ location, fragments }) => `${location}: ${fragments.map(displayFragment).join(", ")}`,
      );
    process.stdout.write(
      `private-content: matched words, without spaces (not recorded):\n${list(shown)}`,
    );
  }
  throw new Error(
    `private-content: run records or the ticket quote a private repository; remove the quotes and resume: ${blocked.join(", ")}`,
  );
}

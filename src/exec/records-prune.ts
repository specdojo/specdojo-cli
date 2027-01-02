import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { InvalidArgumentError, type Command } from "commander";
import { readRecordedEditors } from "../grade/editor.js";
import { resolveRegisterPaths } from "../register/core.js";
import { comparableRealPath } from "../shared/comparable-path.js";
import { isGradeDocument } from "../shared/document-metadata.js";
import { parseSpecdojoNamespace, readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { gitOutput, repoRelative, worktreeStatusPaths } from "../shared/git.js";
import { resolveSyncBranchTargets } from "../shared/register-branch.js";
import { intakeLabels, pendingSyncIntake } from "../shared/register-merge.js";
import {
  isRunLogPath,
  runItemDirectory,
  runRecordsDirectory,
  type RunOrigin,
} from "../shared/run-records.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { addProjectOptions } from "./core.js";
import { readEventFilesFromDirectory } from "./events.js";
import { latestCondenseResults } from "./plans-condense-findings.js";
import { eventsDirForProject, resolveProjectPaths } from "./project.js";
import { registerRecordsAuditCommand } from "./records-audit.js";
import {
  registerItemClosings,
  scheduleTaskClosings,
  worktreeChecker,
  type ItemClosing,
} from "./run-log-expiry.js";
import { isProjectRunLive } from "./watch-control.js";

// 閉じて日数がたった項目の実行の記録を、作業ツリーと Git の追跡から外す。外した記録は Git の履歴に
// 残る。人が呼んだときだけ動き、commit はしない。外す単位は項目で、外してよいと確かめられない項目は
// 理由を付けて残す。job・trial・event・grade の記録は対象にしない。

const PRUNED_ORIGINS = ["register", "schedule"] as const satisfies readonly RunOrigin[];
const DAY_MS = 86_400_000;

export type PruneItem = {
  origin: (typeof PRUNED_ORIGINS)[number];
  item: string;
  /** Repository-relative paths of the tracked records. */
  files: string[];
};

export type RecordsPrunePlan = {
  olderThanDays: number;
  remove: PruneItem[];
  keep: (PruneItem & { reason: string })[];
};

type RunDirectory = { name: string; path: string };

function itemKey(entry: Pick<PruneItem, "origin" | "item">): string {
  return `${entry.origin}/${entry.item}`;
}

function gitPaths(repoRoot: string, args: string[]): string[] {
  return gitOutput(repoRoot, ["--literal-pathspecs", ...args])
    .split("\0")
    .filter(Boolean);
}

function filesBelow(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

/** Tracked records grouped by item, in the order of their paths. */
function trackedItems(repoRoot: string, executionPath: string): PruneItem[] {
  const items: PruneItem[] = [];
  for (const origin of PRUNED_ORIGINS) {
    const root = repoRelative(repoRoot, join(runRecordsDirectory(executionPath), origin));
    const byItem = new Map<string, string[]>();
    for (const path of gitPaths(repoRoot, ["ls-files", "-z", "--", root])) {
      const [item, ...rest] = path.slice(root.length + 1).split("/");
      if (!item || rest.length === 0) continue;
      const files = byItem.get(item);
      if (files) files.push(path);
      else byItem.set(item, [path]);
    }
    for (const [item, files] of byItem) items.push({ origin, item, files });
  }
  return items;
}

function parsedJson(path: string): Record<string, unknown> {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("not a JSON object");
  return value as Record<string, unknown>;
}

/** A run whose stages did not all succeed, or that has no state and a result still in progress. */
function isUnfinishedRun(run: RunDirectory): boolean {
  const statePath = join(run.path, "pipeline-state.json");
  if (existsSync(statePath)) {
    const { stages } = parsedJson(statePath);
    if (typeof stages !== "object" || stages === null) throw new Error("no stages");
    return Object.values(stages).some(
      (stage) => (stage as { status?: unknown } | null)?.status !== "succeeded",
    );
  }
  const resultPath = join(run.path, "result.md");
  return (
    existsSync(resultPath) &&
    readSpecdojoNamespace(readFileSync(resultPath, "utf8")).status === "in_progress"
  );
}

/**
 * The run of an item that a resume could still continue. A resume only takes the latest run, so an
 * earlier attempt that stopped does not count. A review run after the integration has no state of
 * its own, so the latest run with a state is checked too, and a run without a time in its name is
 * always checked.
 */
function resumableRun(itemDirectory: string): string | undefined {
  const time = (name: string): string | undefined => /\d{8}T\d{6}/.exec(name)?.[0];
  const runs = readdirSync(itemDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ name: entry.name, path: join(itemDirectory, entry.name) }));
  const dated = runs
    .filter((run) => time(run.name) !== undefined)
    .sort((a, b) => time(a.name)!.localeCompare(time(b.name)!) || a.name.localeCompare(b.name));
  const candidates = [
    ...runs.filter((run) => time(run.name) === undefined),
    dated.at(-1),
    dated.filter((run) => existsSync(join(run.path, "pipeline-state.json"))).at(-1),
  ];
  return candidates.find((run) => run !== undefined && isUnfinishedRun(run))?.name;
}

/** The first record whose content cannot be read, so that what depends on it is unknown. */
function unreadableRecord(repoRoot: string, files: readonly string[]): string | undefined {
  return files.find((file) => {
    const name = basename(file);
    try {
      if (name === "evidence.json" || name === "pipeline-state.json")
        parsedJson(join(repoRoot, file));
      else if (name === "result.md")
        parseSpecdojoNamespace(readFileSync(join(repoRoot, file), "utf8"));
      return false;
    } catch {
      return true;
    }
  });
}

/** `origin/item` of a file below `runs/`. */
function itemKeyOf(executionPath: string, path: string): string {
  const [origin, item] = relative(runRecordsDirectory(executionPath), path).split(sep);
  return `${origin}/${item}`;
}

/**
 * Items whose evidence names the last writer of a document that exists. Grading compares the grader
 * with that writer, and without the evidence it would silently compare nothing. The register's own
 * tickets and the execution records are not counted: every run writes them, and they are not graded.
 */
function writerItems(params: {
  repoRoot: string;
  projectId: string;
  executionPath: string;
  registerPath: string | undefined;
}): { writers: Set<string>; unavailable: Set<string> } {
  const { repoRoot, projectId, executionPath, registerPath } = params;
  const { editors, unavailable } = readRecordedEditors({
    rootDir: repoRoot,
    projectId,
    executionPath,
  });
  const excluded = [executionPath, ...(registerPath ? [registerPath] : [])]
    .filter((path) => existsSync(path))
    .map((path) => `${comparableRealPath(path)}${sep}`);
  const writers = new Set<string>();
  for (const [document, editor] of editors) {
    if (!isGradeDocument(document) || !existsSync(document)) continue;
    if (excluded.some((prefix) => comparableRealPath(document).startsWith(prefix))) continue;
    writers.add(itemKeyOf(executionPath, editor.evidencePath));
  }
  return {
    writers,
    unavailable: new Set([...unavailable].map((path) => itemKeyOf(executionPath, path))),
  };
}

type Closings = Record<PruneItem["origin"], (item: string) => ItemClosing | { error: string }>;

/** Closings read from this checkout. A record that cannot be read leaves its whole origin unknown. */
function readClosings(projectId: string, schedulePath: string, executionPath: string): Closings {
  const lookup = (read: () => Map<string, ItemClosing>): Closings["register"] => {
    let closings: Map<string, ItemClosing>;
    try {
      closings = read();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return () => ({ error: message.split("\n")[0]! });
    }
    return (item) => closings.get(item) ?? "unknown";
  };
  return {
    register: lookup(() => registerItemClosings(projectId)),
    schedule: lookup(() =>
      scheduleTaskClosings(
        executionPath,
        schedulePath,
        readEventFilesFromDirectory(eventsDirForProject(schedulePath)),
      ),
    ),
  };
}

/** Items with newer bookkeeping on a sync branch, such as a reopening not taken in here yet. */
function itemsAwaitingIntake(
  repoRoot: string,
  projectId: string,
  executionPath: string,
): Set<string> {
  const targets = resolveSyncBranchTargets(projectId, repoRoot);
  const waiting = new Set<string>();
  for (const { source, paths } of pendingSyncIntake(projectId, repoRoot)) {
    const target = targets.find((candidate) => candidate.branch === source);
    if (!target || target.kind === "routine") continue;
    const origin = target.kind === "register" ? "register" : "schedule";
    for (const label of intakeLabels(target, paths))
      waiting.add(itemKeyOf(executionPath, runItemDirectory(executionPath, origin, label)));
  }
  return waiting;
}

/** Select the items to remove and the reason each other item stays. Nothing is changed. */
export function planRecordsPrune(params: {
  repoRoot: string;
  projectId: string;
  schedulePath: string;
  executionPath: string;
  olderThanDays: number;
  now?: Date;
}): RecordsPrunePlan {
  const { repoRoot, projectId, schedulePath, executionPath, olderThanDays } = params;
  const plan: RecordsPrunePlan = { olderThanDays, remove: [], keep: [] };
  const items = trackedItems(repoRoot, executionPath);
  if (items.length === 0) return plan;

  const cutoff = (params.now ?? new Date()).getTime() - olderThanDays * DAY_MS;
  const closings = readClosings(projectId, schedulePath, executionPath);
  const awaitingIntake = itemsAwaitingIntake(repoRoot, projectId, executionPath);
  const hasWorktree = worktreeChecker(repoRoot, projectId);
  const runsRoot = repoRelative(repoRoot, runRecordsDirectory(executionPath));
  const changed = new Set(
    worktreeStatusPaths(repoRoot, [runsRoot]).map((path) =>
      itemKeyOf(executionPath, join(repoRoot, path)),
    ),
  );
  let registerPath: string | undefined;
  try {
    registerPath = resolveRegisterPaths({ project: projectId }).projectRegisterPath;
  } catch {
    // Without a register there are no tickets to leave out.
  }
  const { writers, unavailable } = writerItems({
    repoRoot,
    projectId,
    executionPath,
    registerPath,
  });
  const condensed = new Set(
    [...latestCondenseResults(executionPath, projectId).values()].map(({ path }) =>
      itemKeyOf(executionPath, path),
    ),
  );

  const keepReason = (entry: PruneItem): string | undefined => {
    const key = itemKey(entry);
    const closing = closings[entry.origin](entry.item);
    if (closing === "open") return "not closed";
    if (closing === "unknown") return "no closing time is recorded";
    if (typeof closing === "object") return `closing time cannot be read (${closing.error})`;
    if (closing > cutoff) return `closed less than ${olderThanDays} day(s) ago`;
    if (awaitingIntake.has(key)) return "newer bookkeeping on a sync branch is not taken in";
    if (hasWorktree({ ...entry, run: "" })) return "a worktree remains";

    // An ignored file that is not a log has no copy in the history either.
    const tracked = new Set(entry.files);
    const itemDirectory = join(runRecordsDirectory(executionPath), entry.origin, entry.item);
    const present = new Set(filesBelow(itemDirectory).map((path) => repoRelative(repoRoot, path)));
    if (
      changed.has(key) ||
      entry.files.some((path) => !present.has(path)) ||
      [...present].some((path) => !tracked.has(path) && !isRunLogPath(path))
    )
      return "uncommitted changes";
    if (unreadableRecord(repoRoot, entry.files)) return "a record cannot be read";
    if (resumableRun(itemDirectory)) return "a stopped run can be resumed";
    if (writers.has(key)) return "last recorded writer of a document that exists";
    if (unavailable.has(key)) return "changed a repository that is not available here";
    if (condensed.has(key)) return "latest condense result of a document";
    return undefined;
  };

  for (const entry of items) {
    let reason: string | undefined;
    try {
      reason = keepReason(entry);
    } catch {
      reason = "a record cannot be read";
    }
    if (reason) plan.keep.push({ ...entry, reason });
    else plan.remove.push(entry);
  }
  return plan;
}

/**
 * Remove the planned records from the working tree and the index. `git rm` refuses all of them when
 * one differs from HEAD, so a change made after the plan is not lost. Untracked logs stay.
 */
export function applyRecordsPrune(repoRoot: string, plan: RecordsPrunePlan): void {
  const files = plan.remove.flatMap((entry) => entry.files);
  if (files.length === 0) return;
  const directory = mkdtempSync(join(tmpdir(), "specdojo-records-prune-"));
  try {
    const list = join(directory, "pathspec");
    writeFileSync(list, `${files.join("\0")}\0`, "utf8");
    gitOutput(repoRoot, [
      "--literal-pathspecs",
      "rm",
      "--quiet",
      `--pathspec-from-file=${list}`,
      "--pathspec-file-nul",
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function countFiles(entries: readonly PruneItem[]): number {
  return entries.reduce((count, entry) => count + entry.files.length, 0);
}

export function formatRecordsPrune(plan: RecordsPrunePlan, dryRun: boolean): string {
  const byReason = new Map<string, RecordsPrunePlan["keep"]>();
  for (const entry of plan.keep)
    byReason.set(entry.reason, [...(byReason.get(entry.reason) ?? []), entry]);
  const lines = [
    `${dryRun ? "[dry-run] " : ""}execution records closed ${plan.olderThanDays} or more day(s) ago: ` +
      `${plan.remove.length} item(s), ${countFiles(plan.remove)} file(s) ` +
      `${dryRun ? "to remove" : "removed and staged"}; ${plan.keep.length} item(s) kept`,
    ...plan.remove.map(
      (entry) =>
        `${dryRun ? "remove" : "removed"}: ${itemKey(entry)} (${entry.files.length} file(s))`,
    ),
    ...[...byReason]
      .sort(([a, left], [b, right]) => right.length - left.length || a.localeCompare(b))
      .flatMap(([reason, entries]) => [
        `kept: ${entries.length} item(s), ${countFiles(entries)} file(s): ${reason}`,
        `  ${entries.map(itemKey).join(", ")}`,
      ]),
  ];
  if (!dryRun && plan.remove.length > 0)
    lines.push("Nothing was committed. Review the staged removals and commit them yourself.");
  return `${lines.join("\n")}\n`;
}

function parseDays(value: string): number {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new InvalidArgumentError("Expected a number of days of 0 or more.");
  return Number(value);
}

export function registerExecRecordsCommands(exec: Command): void {
  const records = exec.command("records").description("Maintain the execution records");
  registerRecordsAuditCommand(records);
  const prune = records
    .command("prune")
    .description(
      "Remove the execution records of register items and schedule tasks closed long enough ago from the working tree and Git tracking, without committing. Records that grading, a condense finding or a resume still needs are kept",
    )
    .requiredOption(
      "--older-than <days>",
      "Remove the records of items closed this many or more days ago",
      parseDays,
    );
  addProjectOptions(prune);
  prune.option(
    "--dry-run",
    "Show the items, the number of files and why the other items are kept, without changing anything",
    false,
  );
  prune.action((opts: { project?: string; olderThan: number; dryRun?: boolean }) => {
    try {
      const { projectId, schedulePath, executionPath } = resolveProjectPaths(opts);
      if (!projectId)
        throw new Error("the project is unknown; select it with --project <project-id>");
      const dryRun = Boolean(opts.dryRun);
      if (!dryRun && isProjectRunLive(executionPath))
        throw new Error("an exec run is running; run this again after it ends");
      const repoRoot = resolve(specdojoRootDir());
      const plan = planRecordsPrune({
        repoRoot,
        projectId,
        schedulePath,
        executionPath,
        olderThanDays: opts.olderThan,
      });
      if (!dryRun) applyRecordsPrune(repoRoot, plan);
      process.stdout.write(formatRecordsPrune(plan, dryRun));
    } catch (error) {
      process.stderr.write(
        `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve the cause and run exec records prune again; ref=${opts.project ?? "current project"}\n`,
      );
      process.exitCode = 1;
    }
  });
}

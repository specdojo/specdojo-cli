import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import type { Command } from "commander";
import {
  jobRunId,
  RUN_ORIGINS,
  runDirectoryName,
  runRecordsDirectory,
} from "../shared/run-records.js";
import { isInSyncScope, resolveSyncBranchTargets } from "../shared/register-branch.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { addProjectOptions, resolveProjectContext, resolveProjectId } from "./core.js";
import { qualifyTaskId } from "./shared.js";
import { listRegisteredWorktrees, worktreeNameFromTaskId } from "./worktree.js";
import { auditRecordPathBudget, RUN_RECORD_PATH_BUDGET } from "./record-path-budget.js";
export { RUN_RECORD_PATH_BUDGET } from "./record-path-budget.js";

// 既存の run ディレクトリを、項目 ID を繰り返さない名前へ移す（PJR-ZXC8）。
// `runs/<出どころ>/<項目 ID>/<項目 ID>-<UTC>-<rand>/` → `runs/<出どころ>/<項目 ID>/<UTC>-<rand>/`。
// claim が作る固定の名前の run（`runs/<出どころ>/<項目 ID>/<項目 ID>/`）は `…/<項目 ID>/fixed/` へ移す（PJR-XSZY）。
// Job の古い run（`runs/job/JBR-<slug>-<hash>/…/`）は、状態の JSON の Job の定義の ID と予定の時刻から
// 新しい run ID を導き、`runs/job/<Job の定義の ID>/<UTC>-<hash>/` へ移して状態の JSON も改名する（PJR-HXZ9）。
// 移動は作業ツリーの rename で、Git の index は変えない。stage と commit は呼び出し側が行う。
// rename なので、git の管理外のファイル（.gitignore で除いたログなど）も run と一緒に移る。
// 専用ブランチ（sync・register_sync）を有効にした project では、専用ブランチの範囲のファイル
// （exec のイベント）を書き換えない。イベントは追記だけの記録で統合先では commit できないため、
// 古い置き場を指す参照は読む側（resolveRunRecordRef）で新しい置き場へ読み替える。

const REFERENCE_EXTENSIONS = new Set([".json", ".jsonl", ".md", ".yaml", ".yml"]);
const RUN_REFERENCE =
  /runs\/(register|schedule|job)\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)(?![A-Za-z0-9._-])/g;

export type RunDirectoryMove = { from: string; to: string };
export type LongestPath = { length: number; path: string };
export type RunDirectoryShortening = {
  moves: RunDirectoryMove[];
  updates: { path: string; content: string }[];
  skipped: { path: string; reason: string }[];
  /** Run directories without files (stopped runs); they are left in place. */
  emptyRuns: string[];
  /** Files on a sync branch that reference a moved run; left unchanged and read through. */
  keptReferences: string[];
  files: number;
  longestBefore: LongestPath;
  longestAfter: LongestPath;
  overBudgetBefore: number;
  overBudgetAfter: number;
  recordPathBudget: ReturnType<typeof auditRecordPathBudget>;
};

const posix = (path: string) => path.split(sep).join("/");

function filesBelow(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const child = join(path, entry.name);
      return entry.isDirectory() ? filesBelow(child) : entry.isFile() ? [child] : [];
    });
}

function directoriesBelow(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function longest(paths: readonly string[]): LongestPath {
  return paths.reduce<LongestPath>(
    (best, path) => (path.length > best.length ? { length: path.length, path } : best),
    { length: 0, path: "" },
  );
}

export function retainedItems(
  repoRoot: string,
  projectId: string | undefined,
): (item: string) => boolean {
  let branches: string[] = [];
  try {
    branches = listRegisteredWorktrees(repoRoot)
      .filter((worktree) => worktree.branch?.startsWith("exec/") && existsSync(worktree.path))
      .map((worktree) => worktree.branch!.slice("exec/".length));
  } catch {
    // Outside a Git repository there is no retained exec worktree to protect.
    branches = [];
  }
  return (item) => {
    const names = [worktreeNameFromTaskId(item)];
    if (projectId) names.push(worktreeNameFromTaskId(qualifyTaskId(projectId, item)));
    return branches.some((branch) => names.includes(branch));
  };
}

// Job runs before PJR-HXZ9: `runs/job/JBR-<slug>-<hash>/{JBR-…,JBR-…-review,attempt-<n>}/`
// with the state in `jobs/runs/JBR-<slug>-<hash>.json`. They move to
// `runs/job/<Job definition ID>/<scheduled UTC>-<hash>[-review]/` and take the new run ID.
const LEGACY_JOB_ITEM = /^JBR-[A-Za-z0-9-]+-([0-9a-f]{12})$/;

type LegacyJobRuns = {
  moves: RunDirectoryMove[];
  skipped: { path: string; reason: string }[];
  /** `job/<legacy item>/<run>` → `job/<Job definition ID>/<new run directory>`. */
  renamed: Map<string, string>;
  /** Legacy run ID → new run ID. */
  runIds: Map<string, string>;
};

function readJobRunState(path: string): { jobId: string; scheduledAt: string; refs: string[] } {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (typeof value !== "object" || value === null) throw new Error("not a JSON object");
  const record = value as Record<string, unknown>;
  const { job_id: jobId, scheduled_at: scheduledAt } = record;
  if (typeof jobId !== "string" || typeof scheduledAt !== "string")
    throw new Error("job_id or scheduled_at is missing");
  const refs = [record.plan_ref, record.result_ref].filter(
    (ref): ref is string => typeof ref === "string",
  );
  return { jobId, scheduledAt, refs };
}

// A separately numbered run kept below the legacy item (a review run named by its own run ID).
const OWN_RUN_DIRECTORY = /^\d{8}T\d{6}(?:\d{3})?Z-[A-Za-z0-9]+$/;

/**
 * Directory of each legacy run below `runs/job/<Job definition ID>/`. The Job run itself
 * (`JBR-…`, or the `attempt-<n>` that the state refers to, or the only attempt) takes
 * `<UTC>-<hash>`; its review takes `-review`; other attempts keep their number after the run;
 * a run named by its own `<UTC>-<rand>` run ID keeps that name.
 */
function legacyJobRunTarget(
  item: string,
  name: string,
  base: string,
  runs: readonly string[],
  refs: readonly string[],
): string | undefined {
  if (name === item) return base;
  if (name === `${item}-review`) return `${base}-review`;
  if (OWN_RUN_DIRECTORY.test(name)) return name;
  if (!/^attempt-\d+$/.test(name)) return undefined;
  const referenced = refs.some((ref) => ref.replaceAll("\\", "/").includes(`/${item}/${name}/`));
  const attempts = runs.filter((run) => /^attempt-\d+$/.test(run));
  const sole = attempts.length === 1 && !runs.includes(item);
  return referenced || sole ? base : `${base}-${name}`;
}

function planLegacyJobRuns(
  execution: string,
  isRetained: (item: string) => boolean,
): LegacyJobRuns {
  const plan: LegacyJobRuns = { moves: [], skipped: [], renamed: new Map(), runIds: new Map() };
  const jobRuns = join(runRecordsDirectory(execution), "job");
  const states = join(execution, "jobs", "runs");
  const claimed = new Set<string>();
  for (const item of directoriesBelow(jobRuns)) {
    const hash = LEGACY_JOB_ITEM.exec(item)?.[1];
    if (!hash) continue;
    const itemDirectory = join(jobRuns, item);
    const statePath = join(states, `${item}.json`);
    if (isRetained(item)) {
      plan.skipped.push({ path: itemDirectory, reason: "retained exec worktree" });
      continue;
    }
    let runId: string;
    let jobId: string;
    let refs: string[];
    try {
      const state = readJobRunState(statePath);
      jobId = state.jobId;
      refs = state.refs;
      runId = jobRunId(state.jobId, state.scheduledAt, hash);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      plan.skipped.push({ path: itemDirectory, reason: `Job run state ${item}.json: ${reason}` });
      continue;
    }
    const base = runDirectoryName(jobId, runId);
    const runs = directoriesBelow(itemDirectory).filter(
      (name) => filesBelow(join(itemDirectory, name)).length > 0,
    );
    const targets = runs.map((name) => legacyJobRunTarget(item, name, base, runs, refs));
    const destinations = targets.map((target) => target && join(jobRuns, jobId, target));
    const problem = targets.includes(undefined)
      ? `unknown run directory: ${runs[targets.indexOf(undefined)]}`
      : new Set(targets).size !== targets.length
        ? "several run directories map to one destination"
        : destinations.find((path) => path && (existsSync(path) || claimed.has(path)))
          ? "destination exists"
          : existsSync(join(states, `${runId}.json`))
            ? `Job run state exists: ${runId}.json`
            : undefined;
    if (problem) {
      plan.skipped.push({ path: itemDirectory, reason: problem });
      continue;
    }
    runs.forEach((name, index) => {
      const destination = destinations[index]!;
      claimed.add(destination);
      plan.moves.push({ from: join(itemDirectory, name), to: destination });
      plan.renamed.set(`job/${item}/${name}`, `job/${jobId}/${targets[index]!}`);
    });
    if (existsSync(statePath))
      plan.moves.push({ from: statePath, to: join(states, `${runId}.json`) });
    plan.runIds.set(item, runId);
  }
  return plan;
}

// ID fields of the records of a moved Job run (`run_id`, `task_id`, the plan and result doc
// IDs, …). Commands and log text keep the legacy run ID as they were run.
const RUN_ID_FIELD =
  /((?:^|[\s{,])"?(?:id|task_id|run_id|job_run_id|last_run_id)"?\s*:\s*"?)([A-Za-z0-9:._-]+)/gm;

function renameJobRunIds(content: string, runIds: ReadonlyMap<string, string>): string {
  if (runIds.size === 0 || (!content.includes("JBR-") && !content.includes("jbr-"))) return content;
  const variants = new Map<string, string>();
  for (const [legacy, next] of runIds) {
    variants.set(legacy, next);
    variants.set(`${legacy}-review`, `${next}-review`);
    variants.set(`xep-${legacy.toLowerCase()}`, `xep-${next.toLowerCase()}`);
    variants.set(`xrp-${legacy.toLowerCase()}-review`, `xrp-${next.toLowerCase()}-review`);
  }
  return content.replace(RUN_ID_FIELD, (match, key: string, value: string) => {
    const colon = value.lastIndexOf(":");
    const local = variants.get(value.slice(colon + 1));
    return local ? `${key}${value.slice(0, colon + 1)}${local}` : match;
  });
}

export type RunDirectoryShorteningOptions = {
  /** Repo-relative paths that must not be rewritten (files owned by a sync branch). */
  keepReferences?: (path: string) => boolean;
};

/** Plan the moves and reference updates; nothing is written. */
export function planRunDirectoryShortening(
  repoRoot: string,
  executionPath: string,
  projectId?: string,
  options: RunDirectoryShorteningOptions = {},
): RunDirectoryShortening {
  const root = resolve(repoRoot);
  const execution = resolve(executionPath);
  const runs = runRecordsDirectory(execution);
  const repoRef = (path: string) => posix(relative(root, path));
  const isRetained = retainedItems(root, projectId);
  const moves: RunDirectoryMove[] = [];
  const skipped: RunDirectoryShortening["skipped"] = [];
  const emptyRuns: string[] = [];
  const renamed = new Map<string, string>();

  const jobs = planLegacyJobRuns(execution, isRetained);
  moves.push(...jobs.moves.map((move) => ({ from: repoRef(move.from), to: repoRef(move.to) })));
  skipped.push(...jobs.skipped.map((entry) => ({ ...entry, path: repoRef(entry.path) })));
  for (const [from, to] of jobs.renamed) renamed.set(from, to);

  for (const origin of RUN_ORIGINS) {
    for (const item of directoriesBelow(join(runs, origin))) {
      if (origin === "job" && LEGACY_JOB_ITEM.test(item)) continue;
      const itemDirectory = join(runs, origin, item);
      const names = directoriesBelow(itemDirectory);
      const retained = isRetained(item);
      for (const name of names) {
        let target: string;
        try {
          target = runDirectoryName(item, name);
        } catch {
          continue;
        }
        if (target === name) continue;
        const from = join(itemDirectory, name);
        if (filesBelow(from).length === 0) {
          emptyRuns.push(repoRef(from));
        } else if (retained) {
          skipped.push({ path: repoRef(from), reason: "retained exec worktree" });
        } else if (
          names.includes(target) ||
          moves.some((move) => move.to === repoRef(join(itemDirectory, target)))
        ) {
          skipped.push({ path: repoRef(from), reason: `destination exists: ${target}` });
        } else {
          moves.push({ from: repoRef(from), to: repoRef(join(itemDirectory, target)) });
          renamed.set(`${origin}/${item}/${name}`, `${origin}/${item}/${target}`);
        }
      }
    }
  }

  // Path fields and prose in structured records point at run directories. Rewrite only the
  // exact `runs/<origin>/<item>/<run>` segment; log bodies stay as they were captured.
  const updates: RunDirectoryShortening["updates"] = [];
  const keptReferences: string[] = [];
  if (renamed.size > 0) {
    for (const path of filesBelow(execution)) {
      if (!REFERENCE_EXTENSIONS.has(extname(path))) continue;
      const original = readFileSync(path, "utf8");
      const content = renameJobRunIds(
        original.replace(RUN_REFERENCE, (match, origin: string, item: string, run: string) => {
          const target = renamed.get(`${origin}/${item}/${run}`);
          return target ? `runs/${target}` : match;
        }),
        jobs.runIds,
      );
      if (content === original) continue;
      if (options.keepReferences?.(repoRef(path))) keptReferences.push(repoRef(path));
      else updates.push({ path: repoRef(path), content });
    }
  }

  const before = filesBelow(runs).map(repoRef);
  const prefixes = moves.map((move) => ({ from: `${move.from}/`, to: `${move.to}/` }));
  const after = before.map((path) => {
    const prefix = prefixes.find((candidate) => path.startsWith(candidate.from));
    return prefix ? `${prefix.to}${path.slice(prefix.from.length)}` : path;
  });
  return {
    moves,
    updates,
    skipped,
    emptyRuns,
    keptReferences,
    files: before.length,
    longestBefore: longest(before),
    longestAfter: longest(after),
    overBudgetBefore: before.filter((path) => path.length > RUN_RECORD_PATH_BUDGET).length,
    overBudgetAfter: after.filter((path) => path.length > RUN_RECORD_PATH_BUDGET).length,
    recordPathBudget: auditRecordPathBudget(root, execution),
  };
}

/** Write the reference updates, then rename the run directories. */
export function applyRunDirectoryShortening(repoRoot: string, plan: RunDirectoryShortening): void {
  for (const move of plan.moves) {
    if (existsSync(join(repoRoot, move.to)))
      throw new Error(`Run directory destination already exists: ${move.to}`);
  }
  for (const update of plan.updates)
    writeFileSync(join(repoRoot, update.path), update.content, "utf8");
  for (const move of plan.moves) {
    mkdirSync(dirname(join(repoRoot, move.to)), { recursive: true });
    renameSync(join(repoRoot, move.from), join(repoRoot, move.to));
    // A legacy Job run directory is left empty once its runs moved below the definition ID.
    const parent = dirname(join(repoRoot, move.from));
    if (LEGACY_JOB_ITEM.test(basename(parent)) && readdirSync(parent).length === 0)
      rmdirSync(parent);
  }
}

export function formatRunDirectoryShortening(
  plan: RunDirectoryShortening,
  dryRun: boolean,
): string {
  const lines = [
    `${dryRun ? "[dry-run] " : ""}run directories: ${plan.moves.length} moved, ${plan.skipped.length} skipped; reference files updated: ${plan.updates.length}`,
    `files under runs/: ${plan.files}; over ${RUN_RECORD_PATH_BUDGET} characters: ${plan.overBudgetBefore} -> ${plan.overBudgetAfter}`,
    `runs/ and exec/events/ path budget (before moves): ${plan.recordPathBudget.files} files; ${plan.recordPathBudget.over.length} errors; ${plan.recordPathBudget.historicalOver.length} historical over-budget files excluded`,
    `empty run directories left in place: ${plan.emptyRuns.length}`,
    `sync branch files left unchanged (legacy references are read through): ${plan.keptReferences.length}`,
    `longest path: ${plan.longestBefore.length} -> ${plan.longestAfter.length} characters`,
    `  ${plan.longestAfter.path}`,
    ...plan.skipped.map((entry) => `skipped: ${entry.path} (${entry.reason})`),
  ];
  return `${lines.join("\n")}\n`;
}

export function registerShortenRunDirsCommand(exec: Command): void {
  const command = exec
    .command("shorten-run-dirs")
    .description(
      "Rename run directories that repeat the item ID to runs/<origin>/<item>/<UTC>-<rand>/ (a fixed-name run <item>/<item>/ to <item>/fixed/), move legacy Job runs (JBR-…) to runs/job/<job-id>/<UTC>-<hash>/ and update references",
    );
  addProjectOptions(command);
  command.option("--dry-run", "Report the moves and path lengths without writing", false);
  command.action((opts: { project?: string; dryRun?: boolean }) => {
    try {
      const { executionPath } = resolveProjectContext(opts);
      const root = specdojoRootDir();
      const projectId = resolveProjectId(opts);
      const targets = projectId ? resolveSyncBranchTargets(projectId) : [];
      const plan = planRunDirectoryShortening(root, executionPath, projectId, {
        keepReferences: (path) => isInSyncScope(targets, path),
      });
      if (!opts.dryRun) applyRunDirectoryShortening(root, plan);
      process.stdout.write(formatRunDirectoryShortening(plan, Boolean(opts.dryRun)));
    } catch (error) {
      process.stderr.write(
        `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve the run directory precondition; ref=${opts.project ?? "current project"}\n`,
      );
      process.exitCode = 1;
    }
  });
}

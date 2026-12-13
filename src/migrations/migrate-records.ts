// 版を上げたときの記録の移行の入口（PJR-0E58）。記録の移行の段 6 つを決まった順番で流す。
//
// 1. run-records: 古い `exec/plans`・`results`・`evidence` を `runs/` へ（migrate-run-records）
// 2. run-dirs: run のディレクトリ名と Job の run の配置（exec shorten-run-dirs）。
//    項目 ID をそのまま名前にした run は `fixed` へ移す（PJR-XSZY）
// 3. item-named-runs: 項目 ID をそのまま名前にした run を `<UTC>-<識別子>` へ（migrate-item-named-runs）。
//    run-dirs の後に流すため、入口からは移すものが残らない
// 4. events: 直下の event をタスクのディレクトリへ（exec move-events）
// 5. record-layout: Job の状態・reports・routines・stops・watch（migrate-record-layout）
// 6. trial-records: trials（migrate-trial-records）
//
// 各段は何度流しても同じ結果になる。`--dry-run` は段ごとの移すもの・書き換えるもの・移せないもの
// （missing・skipped）を示す。本番は各段を移して stage まで行い、commit はしない。ある段が
// 失敗したらそこで止まり、止まった段を示す。
//
// exec-events の専用ブランチ（`sync` か `register_sync`）を有効にした project では、event の移動を
// 統合ブランチで commit すると register-branch-guard が止める（PJR-G2CC の 2 回目と同じ扱い）。
// そのため統合ブランチでは events の段を移さずに手順を示し（deferred）、専用ブランチの worktree で
// 流したときは events の段だけを行う。専用ブランチで commit・branch-push し、統合ブランチへ
// branch-merge で取り込む。
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { Command } from "commander";
import { isMainModule } from "../shared/is-main-module.js";
import { applyEventMoves, planEventMoves, stageEventMoves } from "../exec/move-events.js";
import {
  applyRunDirectoryShortening,
  planRunDirectoryShortening,
  type RunDirectoryShortening,
} from "../exec/shorten-run-dirs.js";
import { gitEnvironment } from "../shared/git-environment.js";
import {
  DEFAULT_REGISTER_DATE_TIMEZONE,
  getProjectExecutionPath,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import {
  applyItemNamedRunMigration,
  planItemNamedRunMigration,
} from "./migrate-item-named-runs.js";
import {
  applyRecordLayoutMigration,
  planRecordLayoutMigration,
  preflightRecordLayoutMigration,
} from "./migrate-record-layout.js";
import {
  applyRecordMigration,
  planRecordMigration,
  preflightRecordMigration,
} from "./migrate-run-records.js";
import {
  applyTrialMigration,
  planTrialMigration,
  preflightTrialMigration,
} from "./migrate-trial-records.js";

export const MIGRATION_STAGES = [
  "run-records",
  "run-dirs",
  "item-named-runs",
  "events",
  "record-layout",
  "trial-records",
] as const;
export type MigrationStageName = (typeof MIGRATION_STAGES)[number];

export type MigrationStageReport = {
  stage: MigrationStageName;
  moves: { from: string; to: string }[];
  /** Files whose content is rewritten (repository-relative, after the move). */
  updates: string[];
  missing: { path: string; reason: string }[];
  skipped: { path: string; reason: string }[];
  notes: string[];
  /**
   * The stage was not run on this branch. `moves` still lists what it would move, so a deferred
   * stage with moves is not empty; `steps` say where and how to run it.
   */
  deferred?: { branch: string; steps: string[] };
};

export type RecordsMigrationReport = {
  project: string;
  dry_run: boolean;
  stages: MigrationStageReport[];
  /** The stage that stopped the migration; later stages did not run. */
  failed?: { stage: MigrationStageName; message: string };
};

export type RecordsMigrationContext = {
  repoRoot: string;
  projectId: string;
  project: SpecDojoProjectConfig;
};

export type RecordsMigrationOptions = {
  dryRun: boolean;
  /** How the steps of a deferred stage call this entry (default: the installed package path). */
  entryCommand?: string;
};

type PlannedStage = { report: MigrationStageReport; apply: () => void; preflight: () => void };

const DEFAULT_ENTRY_COMMAND = "node node_modules/specdojo/dist/migrations/migrate-records.js";

const posix = (path: string): string => path.split(sep).join("/");
const GIT_MAX_BUFFER = 256 * 1024 * 1024;

function git(repoRoot: string, args: string[]): string {
  const result = spawnSync("git", args, {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER,
  });
  if (result.error) throw new Error(`git ${args[0]} failed: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

function emptyReport(stage: MigrationStageName): MigrationStageReport {
  return { stage, moves: [], updates: [], missing: [], skipped: [], notes: [] };
}

/** Repo-relative prefix of the exec events directory when a sync branch publishes it. */
function syncedEventsPrefix(
  context: RecordsMigrationContext,
  execution: string,
): string | undefined {
  const { project } = context;
  if (!project.sync?.enabled && !project.register_sync?.enabled) return undefined;
  return `${posix(relative(context.repoRoot, join(execution, "exec", "events")))}/`;
}

function execEventsBranch(context: RecordsMigrationContext): string | undefined {
  const { project, projectId } = context;
  if (project.sync?.enabled)
    return (
      project.sync.branches?.["exec-events"]?.branch?.trim() ||
      `project/${projectId}/sync/exec-events`
    );
  if (project.register_sync?.enabled)
    return project.register_sync.branch?.trim() || `project/${projectId}/register`;
  return undefined;
}

function currentBranch(repoRoot: string): string | undefined {
  const result = spawnSync("git", ["symbolic-ref", "--quiet", "--short", "HEAD"], {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
  });
  return result.status === 0 ? result.stdout.trim() || undefined : undefined;
}

/** The worktree that has `branch` checked out, if any. */
function worktreeOfBranch(repoRoot: string, branch: string): string | undefined {
  let path: string | undefined;
  for (const line of git(repoRoot, ["worktree", "list", "--porcelain", "-z"]).split("\0")) {
    if (line.startsWith("worktree ")) path = line.slice("worktree ".length);
    if (line === `branch refs/heads/${branch}`) return path;
  }
  return undefined;
}

/** Steps for the events stage when it is deferred from the integration branch. */
function eventsBranchSteps(
  context: RecordsMigrationContext,
  eventsBranch: string,
  entryCommand: string,
): string[] {
  const { projectId, repoRoot } = context;
  const worktree = worktreeOfBranch(repoRoot, eventsBranch);
  return [
    "Commit the moves of the other stages on this branch; they do not touch exec/events.",
    worktree
      ? `In the worktree of ${eventsBranch} (${worktree}), with no exec run writing events, run \`${entryCommand} --project ${projectId}\`; only the events stage runs there and stages the moves.`
      : `Prepare the worktree of ${eventsBranch} with \`specdojo register branch-refresh --project ${projectId} --sync exec-events\` (\`git worktree list\` shows it), then, with no exec run writing events, run \`${entryCommand} --project ${projectId}\` there; only the events stage runs and stages the moves.`,
    `Commit the moves in that worktree and publish them with \`specdojo register branch-push --project ${projectId} --sync exec-events\`.`,
    `On this branch, take them in with \`specdojo register branch-merge --project ${projectId}\`, then run \`${entryCommand} --project ${projectId} --dry-run\` again.`,
  ];
}

/**
 * `exec shorten-run-dirs` renames in the work tree only. Stage the removal of each tracked file
 * below a moved run, its new path, and each rewritten tracked file, so the next stages and the
 * commit see one consistent index. Files that Git did not track (ignored logs) stay untracked.
 */
function stageRunDirectoryShortening(
  repoRoot: string,
  plan: Pick<RunDirectoryShortening, "moves" | "updates">,
  tracked: ReadonlySet<string>,
): void {
  if (plan.moves.length === 0 && plan.updates.length === 0) return;
  const prefixes = plan.moves.map((move) => ({ from: `${move.from}/`, to: `${move.to}/` }));
  const moved = (path: string): string => {
    const prefix = prefixes.find((candidate) => path.startsWith(candidate.from));
    return prefix ? `${prefix.to}${path.slice(prefix.from.length)}` : path;
  };
  const paths = new Set<string>();
  for (const path of tracked) {
    const next = moved(path);
    if (next !== path) {
      paths.add(path);
      paths.add(next);
    }
  }
  for (const update of plan.updates) {
    if (tracked.has(update.path)) paths.add(moved(update.path));
  }
  if (paths.size === 0) return;
  const directory = mkdtempSync(join(tmpdir(), "specdojo-migrate-records-"));
  try {
    const pathspecFile = join(directory, "pathspec");
    writeFileSync(pathspecFile, `${[...paths].sort().join("\0")}\0`, "utf8");
    // `-f` keeps a tracked file tracked at its new path even when an ignore rule matches it,
    // as `git mv` would.
    git(repoRoot, [
      "--literal-pathspecs",
      "add",
      "-A",
      "-f",
      `--pathspec-from-file=${pathspecFile}`,
      "--pathspec-file-nul",
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function trackedBelow(repoRoot: string, directory: string): Set<string> {
  const path = posix(relative(repoRoot, directory));
  return new Set(
    git(repoRoot, ["--literal-pathspecs", "ls-files", "-z", "--", path])
      .split("\0")
      .filter(Boolean),
  );
}

function planStage(
  stage: MigrationStageName,
  context: RecordsMigrationContext,
  execution: string,
): PlannedStage {
  const { repoRoot: root, projectId } = context;
  const report = emptyReport(stage);
  switch (stage) {
    case "run-records": {
      const plan = planRecordMigration(root, execution, projectId);
      report.moves = plan.moves;
      report.updates = plan.updates.map(({ path }) => path);
      report.missing = plan.missing.flatMap((entry) =>
        entry.files.map((path) => ({ path, reason: entry.reason })),
      );
      report.skipped = plan.skipped;
      return {
        report,
        preflight: () => preflightRecordMigration(root, plan, projectId),
        apply: () => applyRecordMigration(root, plan, projectId),
      };
    }
    case "run-dirs": {
      const eventsPrefix = syncedEventsPrefix(context, execution);
      const plan = planRunDirectoryShortening(root, execution, projectId, {
        keepReferences: (path) => eventsPrefix !== undefined && path.startsWith(eventsPrefix),
      });
      report.moves = plan.moves;
      report.updates = plan.updates.map(({ path }) => path);
      report.skipped = plan.skipped;
      if (plan.emptyRuns.length)
        report.notes.push(`empty run directories left in place: ${plan.emptyRuns.length}`);
      if (plan.keptReferences.length)
        report.notes.push(
          `sync branch files left unchanged (legacy references are read through): ${plan.keptReferences.length}`,
        );
      return {
        report,
        preflight: () => undefined,
        apply: () => {
          const tracked = trackedBelow(root, execution);
          applyRunDirectoryShortening(root, plan);
          stageRunDirectoryShortening(root, plan, tracked);
        },
      };
    }
    case "item-named-runs": {
      const eventsPrefix = syncedEventsPrefix(context, execution);
      const plan = planItemNamedRunMigration(root, execution, projectId, {
        keepReferences: (path) => eventsPrefix !== undefined && path.startsWith(eventsPrefix),
      });
      report.moves = plan.moves;
      report.updates = plan.updates.map(({ path }) => path);
      report.skipped = plan.skipped;
      if (plan.keptReferences.length)
        report.notes.push(
          `sync branch files left unchanged (legacy references are read through): ${plan.keptReferences.length}`,
        );
      return {
        report,
        preflight: () => undefined,
        apply: () => {
          const tracked = trackedBelow(root, execution);
          applyItemNamedRunMigration(root, plan);
          stageRunDirectoryShortening(root, plan, tracked);
        },
      };
    }
    case "events": {
      const plan = planEventMoves(root, join(execution, "exec", "events"));
      report.moves = plan.moves;
      report.skipped = plan.skipped;
      return {
        report,
        preflight: () => undefined,
        apply: () => {
          applyEventMoves(root, plan);
          stageEventMoves(root, plan);
        },
      };
    }
    case "record-layout": {
      const timeZone =
        context.project.run?.register_date_timezone?.trim() || DEFAULT_REGISTER_DATE_TIMEZONE;
      const plan = planRecordLayoutMigration(root, execution, timeZone);
      report.moves = [
        ...plan.moves.map(({ from, to }) => ({ from, to })),
        ...plan.splits.flatMap((split) =>
          split.to.map(({ path }) => ({ from: split.from, to: path })),
        ),
      ];
      report.updates = plan.moves.filter((move) => move.content !== undefined).map(({ to }) => to);
      report.skipped = plan.skipped;
      return {
        report,
        preflight: () => preflightRecordLayoutMigration(root, plan),
        apply: () => applyRecordLayoutMigration(root, plan),
      };
    }
    case "trial-records": {
      const plan = planTrialMigration(root, execution);
      report.moves = plan.moves;
      report.updates = plan.updates.map(({ path }) => path);
      report.skipped = plan.skipped;
      return {
        report,
        preflight: () => preflightTrialMigration(root, plan),
        apply: () => applyTrialMigration(root, plan),
      };
    }
  }
}

/** Whether a stage has nothing to move or rewrite. */
export function isStageEmpty(report: MigrationStageReport): boolean {
  return report.moves.length === 0 && report.updates.length === 0;
}

/**
 * Run the stages in order. A dry run plans each stage on the current tree and checks the same
 * preconditions as the stage itself; nothing is written. Otherwise each stage is planned on the
 * tree that the previous stages left, moved and staged. The first failing stage stops the run.
 */
/**
 * With an exec-events sync branch, the events stage runs only on that branch and every other stage
 * only off it. Returns the deferral of `stage` on `branch`, or undefined when it runs here.
 */
function deferral(
  stage: MigrationStageName,
  context: RecordsMigrationContext,
  branch: string | undefined,
  entryCommand: string,
): MigrationStageReport["deferred"] {
  const eventsBranch = execEventsBranch(context);
  if (!eventsBranch) return undefined;
  const onEventsBranch = branch === eventsBranch;
  if (stage === "events" && !onEventsBranch)
    return {
      branch: eventsBranch,
      steps: eventsBranchSteps(context, eventsBranch, entryCommand),
    };
  if (stage !== "events" && onEventsBranch)
    return {
      branch: "the integration branch",
      steps: [
        `${eventsBranch} carries only exec/events; run \`${entryCommand} --project ${context.projectId}\` on the integration branch for this stage.`,
      ],
    };
  return undefined;
}

export function migrateRecords(
  context: RecordsMigrationContext,
  options: RecordsMigrationOptions,
): RecordsMigrationReport {
  const root = resolve(context.repoRoot);
  const execution = resolve(root, getProjectExecutionPath(context.project));
  const rel = relative(root, execution);
  if (rel === ".." || rel.startsWith(`..${sep}`))
    throw new Error("Execution path outside repository");
  const resolved = { ...context, repoRoot: root };
  const report: RecordsMigrationReport = {
    project: context.projectId,
    dry_run: options.dryRun,
    stages: [],
  };
  const branch = currentBranch(root);
  const entryCommand = options.entryCommand ?? DEFAULT_ENTRY_COMMAND;
  for (const stage of MIGRATION_STAGES) {
    let planned: PlannedStage | undefined;
    try {
      const deferred = deferral(stage, resolved, branch, entryCommand);
      if (deferred && stage !== "events") {
        // Off its branch a stage is not planned: its records are not on the events branch.
        report.stages.push({ ...emptyReport(stage), deferred });
        continue;
      }
      planned = planStage(stage, resolved, execution);
      report.stages.push(planned.report);
      if (deferred) {
        // The events stage reports what is left to move on the events branch without moving it.
        if (planned.report.moves.length) planned.report.deferred = deferred;
        continue;
      }
      if (options.dryRun) {
        const earlier = report.stages
          .slice(0, -1)
          .some((entry) => !entry.deferred && !isStageEmpty(entry));
        if (earlier)
          planned.report.notes.push(
            "planned on the current tree; the earlier stages change what this stage moves when they run",
          );
        planned.preflight();
      } else {
        planned.apply();
      }
    } catch (error) {
      if (!planned) report.stages.push(emptyReport(stage));
      report.failed = { stage, message: error instanceof Error ? error.message : String(error) };
      break;
    }
  }
  return report;
}

export function migrationMain(args = process.argv.slice(2)): void {
  new Command()
    .name("node node_modules/specdojo/dist/migrations/migrate-records.js")
    .description(
      `Migrate the execution records of a project to the layout of this version in order: ${MIGRATION_STAGES.join(" -> ")} (stages the moves; does not commit)`,
    )
    .option(
      "--project <id>",
      "Project in .specdojo/specdojo.config.json (default: current project)",
    )
    .option(
      "--dry-run",
      "List the moves, rewrites, missing and skipped records of each stage without changing files",
      false,
    )
    .action((opts: { project?: string; dryRun: boolean }) => {
      try {
        const root = specdojoRootDir();
        // Read project paths without loading .env or starting the ordinary CLI.
        const config = JSON.parse(
          readFileSync(join(root, ".specdojo/specdojo.config.json"), "utf8"),
        ) as SpecDojoConfig;
        const projectId =
          opts.project?.trim() ||
          process.env.SPECDOJO_PROJECT?.trim() ||
          config.current_project ||
          Object.keys(config.projects ?? {})[0];
        const project = projectId ? config.projects?.[projectId] : undefined;
        if (!projectId || !project) throw new Error(`Unknown project: ${projectId}`);
        const report = migrateRecords(
          { repoRoot: root, projectId, project },
          { dryRun: opts.dryRun, entryCommand: `node ${resolve(process.argv[1] ?? "")}` },
        );
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        if (report.failed) {
          process.stderr.write(
            `blocked: stage ${report.failed.stage} failed: ${report.failed.message}; need=resolve the stage and run the migration again; ref=${projectId}\n`,
          );
          process.exitCode = 1;
        }
      } catch (error) {
        process.stderr.write(
          `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve migration precondition; ref=${opts.project ?? "current project"}\n`,
        );
        process.exitCode = 1;
      }
    })
    .parse(args, { from: "user" });
}

if (isMainModule(import.meta.url)) migrationMain();

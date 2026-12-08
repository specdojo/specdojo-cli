// 記録の置き場と名前を実行記録の規則（項目ごとのディレクトリの下に `<UTC>-<乱数>`、時刻は
// ISO 8601 の基本形式で秒まで）へ移す道具（PJR-NKM7）。`--dry-run` で移す元と先を示し、本番では
// 移して stage する。commit はしない。何度流しても同じ結果になり、2 回目は移すものが 0 件になる。
//
// - Job の状態の JSON: `jobs/runs/<run ID>.json` → その run のディレクトリの `job-run.json`
// - reports: `<種類>-<ミリ秒付きの時刻>.md`・`<種類>-<日付>.md` → `<種類>-<UTC>.md`（文書 id は変えない）
// - routines の failures: `<routine-id>/<UUID>.json` → `<routine-id>/<UTC>-<乱数>.json`（`run_id` も合わせる）
// - stops: `exec/stops/<UTC>-<対象>.json` → `exec/stops/<対象>/<UTC>-<乱数>.json`
// - watch の event: `watch/watch-events.jsonl` → `watch/events/<UTC>-<乱数>[-<連番>].json`
//
// 乱数は移す元のパスのハッシュから決めるため、`--dry-run` と本番で同じ名前になる。記録の本文に
// 残る昔のパス（ログ・evidence・個票の文）は書き換えない。
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Command } from "commander";
import { jobRunStatePath, legacyJobRunsDirectory } from "../job/run-state.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { compactUtcSeconds, dayStartStamp, RECORD_NAME } from "../shared/record-names.js";
import {
  DEFAULT_REGISTER_DATE_TIMEZONE,
  getProjectExecutionPath,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";

export type LayoutRecordKind = "job-state" | "report" | "routine-failure" | "stop";

/** 1 つのファイルを移す。`content` があれば移した後の中身をそれにする。 */
export type LayoutMove = { kind: LayoutRecordKind; from: string; to: string; content?: string };

/** 追記の記録を 1 件ずつのファイルに分ける。 */
export type LayoutSplit = {
  kind: "watch-events";
  from: string;
  to: { path: string; content: string }[];
};

export type RecordLayoutMigration = {
  moves: LayoutMove[];
  splits: LayoutSplit[];
  skipped: { path: string; reason: string }[];
};

const posix = (path: string): string => path.split(sep).join("/");
const GIT_MAX_BUFFER = 256 * 1024 * 1024;

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 8);
}

function files(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
}

function directories(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function readJsonRecord(path: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    throw new Error("not a JSON object");
  return parsed as Record<string, unknown>;
}

function planJobStates(repoRoot: string, executionPath: string, plan: RecordLayoutMigration): void {
  const directory = legacyJobRunsDirectory(executionPath);
  for (const name of files(directory).filter((file) => file.endsWith(".json"))) {
    const source = join(directory, name);
    let runId = name.slice(0, -".json".length);
    try {
      const recorded = readJsonRecord(source).run_id;
      if (typeof recorded === "string" && recorded) runId = recorded;
    } catch (error) {
      plan.skipped.push({
        path: posix(relative(repoRoot, source)),
        reason: `invalid Job run state: ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    // A Job run before PJR-HXZ9 (`JBR-…`) takes a new run ID in `exec shorten-run-dirs`; moving
    // its state first would put it in a run directory that does not exist after the rename.
    if (/^JBR-/u.test(runId)) {
      plan.skipped.push({
        path: posix(relative(repoRoot, source)),
        reason: "legacy Job run (JBR-); exec shorten-run-dirs renames it first",
      });
      continue;
    }
    plan.moves.push({
      kind: "job-state",
      from: posix(relative(repoRoot, source)),
      to: posix(relative(repoRoot, jobRunStatePath(executionPath, runId))),
    });
  }
}

/** 報告の名前の時刻を `<UTC>` に直す。直す必要がなければ undefined、直せなければ null。 */
function reportStampFor(stamp: string, timeZone: string): string | null | undefined {
  if (/^\d{8}T\d{6}Z$/.test(stamp)) return undefined;
  const milliseconds = /^(\d{8}T\d{6})\d{3}Z$/.exec(stamp);
  if (milliseconds) return `${milliseconds[1]}Z`;
  const date = /^(\d{4})(\d{2})(\d{2})$/.exec(stamp);
  if (date) return dayStartStamp(`${date[1]}-${date[2]}-${date[3]}`, timeZone);
  return null;
}

function planReports(
  repoRoot: string,
  executionPath: string,
  timeZone: string,
  plan: RecordLayoutMigration,
): void {
  const reports = join(executionPath, "reports");
  for (const kind of directories(reports)) {
    for (const name of files(join(reports, kind)).filter((file) => file.endsWith(".md"))) {
      const source = join(reports, kind, name);
      const path = posix(relative(repoRoot, source));
      if (!name.startsWith(`${kind}-`)) {
        plan.skipped.push({ path, reason: `report name does not start with ${kind}-` });
        continue;
      }
      const stamp = name.slice(kind.length + 1, -".md".length);
      const next = reportStampFor(stamp, timeZone);
      if (next === undefined) continue;
      if (next === null) {
        plan.skipped.push({ path, reason: `unknown report time: ${stamp}` });
        continue;
      }
      // 文書 id は変えない。ファイル名を変えても id を保つ運用で、wikilink が id で引いているため。
      plan.moves.push({
        kind: "report",
        from: path,
        to: posix(relative(repoRoot, join(reports, kind, `${kind}-${next}.md`))),
      });
    }
  }
}

function planRoutineFailures(
  repoRoot: string,
  executionPath: string,
  plan: RecordLayoutMigration,
): void {
  const failures = join(executionPath, "routines", "failures");
  for (const routine of directories(failures)) {
    for (const name of files(join(failures, routine)).filter((file) => file.endsWith(".json"))) {
      if (RECORD_NAME.test(name.slice(0, -".json".length))) continue;
      const source = join(failures, routine, name);
      const path = posix(relative(repoRoot, source));
      let record: Record<string, unknown>;
      try {
        record = readJsonRecord(source);
      } catch (error) {
        plan.skipped.push({
          path,
          reason: `invalid routine failure: ${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      const time = [record.completed_at, record.started_at].find(
        (value): value is string => typeof value === "string" && Number.isFinite(Date.parse(value)),
      );
      if (!time) {
        plan.skipped.push({ path, reason: "routine failure has no completed_at or started_at" });
        continue;
      }
      const runId = `${compactUtcSeconds(time)}-${shortHash(path)}`;
      plan.moves.push({
        kind: "routine-failure",
        from: path,
        to: posix(relative(repoRoot, join(failures, routine, `${runId}.json`))),
        content: `${JSON.stringify({ ...record, run_id: runId }, null, 2)}\n`,
      });
    }
  }
}

function planStops(repoRoot: string, executionPath: string, plan: RecordLayoutMigration): void {
  const stops = join(executionPath, "exec", "stops");
  for (const name of files(stops).filter((file) => file.endsWith(".json"))) {
    const path = posix(relative(repoRoot, join(stops, name)));
    const match = /^(\d{8}T\d{6}Z)-(.+)\.json$/.exec(name);
    if (!match) {
      plan.skipped.push({ path, reason: "stop name is not <UTC>-<target>.json" });
      continue;
    }
    plan.moves.push({
      kind: "stop",
      from: path,
      to: posix(relative(repoRoot, join(stops, match[2]!, `${match[1]}-${shortHash(path)}.json`))),
    });
  }
}

function planWatchEvents(
  repoRoot: string,
  executionPath: string,
  plan: RecordLayoutMigration,
): void {
  const source = join(executionPath, "watch", "watch-events.jsonl");
  if (!existsSync(source)) return;
  const path = posix(relative(repoRoot, source));
  const events = join(executionPath, "watch", "events");
  const raw = readFileSync(source, "utf8")
    .split(/\r?\n/u)
    .filter((line) => line.trim());
  const sequences = new Map<string, number>();
  const to: LayoutSplit["to"] = [];
  for (const [index, line] of raw.entries()) {
    let ts: unknown;
    try {
      ts = (JSON.parse(line) as { ts?: unknown }).ts;
    } catch {
      plan.skipped.push({ path, reason: `line ${index + 1} is not JSON; nothing was split` });
      return;
    }
    if (typeof ts !== "string" || !Number.isFinite(Date.parse(ts))) {
      plan.skipped.push({ path, reason: `line ${index + 1} has no ts; nothing was split` });
      return;
    }
    // 同じ秒の event は同じ乱数と連番で、元の行の順を保つ。
    const utc = compactUtcSeconds(ts);
    const sequence = (sequences.get(utc) ?? 0) + 1;
    sequences.set(utc, sequence);
    const name = `${utc}-${shortHash(`${path}:${utc}`)}${sequence === 1 ? "" : `-${sequence}`}.json`;
    to.push({ path: posix(relative(repoRoot, join(events, name))), content: `${line}\n` });
  }
  plan.splits.push({ kind: "watch-events", from: path, to });
}

/** 移す計画を作る。ファイルは変えない。 */
export function planRecordLayoutMigration(
  repoRoot: string,
  executionPath: string,
  timeZone: string,
): RecordLayoutMigration {
  const plan: RecordLayoutMigration = { moves: [], splits: [], skipped: [] };
  planJobStates(repoRoot, executionPath, plan);
  planReports(repoRoot, executionPath, timeZone, plan);
  planRoutineFailures(repoRoot, executionPath, plan);
  planStops(repoRoot, executionPath, plan);
  planWatchEvents(repoRoot, executionPath, plan);
  return plan;
}

function git(repoRoot: string, args: string[]): string {
  const result = spawnSync("git", args, {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER,
  });
  if (result.error) throw new Error(`git ${args[0]} failed: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
}

function trackedFiles(repoRoot: string, paths: readonly string[]): Set<string> {
  if (paths.length === 0) return new Set();
  return new Set(
    git(repoRoot, ["ls-files", "-z", "--", ...paths.map((path) => `:(literal)${path}`)])
      .split("\0")
      .filter(Boolean),
  );
}

/** 移す元が普通のファイルで、移す先が空いていることを確かめる。 */
export function preflightRecordLayoutMigration(
  repoRoot: string,
  plan: RecordLayoutMigration,
): void {
  const destinations = new Set<string>();
  const sources = [...plan.moves.map((move) => move.from), ...plan.splits.map((s) => s.from)];
  for (const source of sources) {
    const absolute = join(repoRoot, source);
    if (!existsSync(absolute) || !lstatSync(absolute).isFile())
      throw new Error(`Migration source is not a regular file: ${source}`);
  }
  const targets = [
    ...plan.moves.map((move) => move.to),
    ...plan.splits.flatMap((split) => split.to.map((item) => item.path)),
  ];
  for (const target of targets) {
    if (destinations.has(target) || existsSync(join(repoRoot, target)))
      throw new Error(`Migration destination already exists: ${target}`);
    destinations.add(target);
  }
}

/** 移して stage する。commit はしない。 */
export function applyRecordLayoutMigration(repoRoot: string, plan: RecordLayoutMigration): void {
  preflightRecordLayoutMigration(repoRoot, plan);
  const tracked = trackedFiles(repoRoot, [
    ...plan.moves.map((move) => move.from),
    ...plan.splits.map((split) => split.from),
  ]);
  const staged: string[] = [];
  for (const move of plan.moves) {
    mkdirSync(dirname(join(repoRoot, move.to)), { recursive: true });
    if (tracked.has(move.from)) git(repoRoot, ["mv", "--", move.from, move.to]);
    else renameSync(join(repoRoot, move.from), join(repoRoot, move.to));
    if (move.content !== undefined) writeFileSync(join(repoRoot, move.to), move.content, "utf8");
    staged.push(move.to);
  }
  for (const split of plan.splits) {
    for (const item of split.to) {
      mkdirSync(dirname(join(repoRoot, item.path)), { recursive: true });
      writeFileSync(join(repoRoot, item.path), item.content, { encoding: "utf8", flag: "wx" });
      staged.push(item.path);
    }
    if (tracked.has(split.from)) git(repoRoot, ["rm", "-q", "--", split.from]);
    else unlinkSync(join(repoRoot, split.from));
  }
  if (staged.length) git(repoRoot, ["add", "--", ...staged.map((path) => `:(literal)${path}`)]);
}

export function migrationMain(args = process.argv.slice(2)): void {
  new Command()
    .name("node node_modules/specdojo/dist/migrations/migrate-record-layout.js")
    .description(
      "Move Job run states, reports, routine failures, stops and watch events to the <UTC>-<random> layout (stages the moves; does not commit)",
    )
    .option(
      "--project <id>",
      "Project in .specdojo/specdojo.config.json (default: current project)",
    )
    .option("--dry-run", "List the moves without changing files", false)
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
        if (!project) throw new Error(`Unknown project: ${projectId}`);
        const execution = resolve(root, getProjectExecutionPath(project));
        const rel = relative(root, execution);
        if (rel === ".." || rel.startsWith(`..${sep}`))
          throw new Error("Execution path outside repository");
        const timeZone =
          project.run?.register_date_timezone?.trim() || DEFAULT_REGISTER_DATE_TIMEZONE;
        const plan = planRecordLayoutMigration(root, execution, timeZone);
        process.stdout.write(
          `${JSON.stringify(
            {
              moves: plan.moves.map(({ kind, from, to }) => ({ kind, from, to })),
              splits: plan.splits.map(({ kind, from, to }) => ({
                kind,
                from,
                to: to.map(({ path }) => path),
              })),
              skipped: plan.skipped,
            },
            null,
            2,
          )}\n`,
        );
        if (opts.dryRun) preflightRecordLayoutMigration(root, plan);
        else applyRecordLayoutMigration(root, plan);
      } catch (error) {
        process.stderr.write(
          `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve migration precondition; ref=${opts.project ?? "current project"}\n`,
        );
        process.exitCode = 1;
      }
    })
    .parse(args, { from: "user" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  migrationMain();

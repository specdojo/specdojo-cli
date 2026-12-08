import { scheduleTaskContext } from "../../shared/schedule-task-id.js";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type ClaimNextSnapshot,
  type CpmResult,
  type ReadySnapshot,
  type ScheduleIndex,
  type SchedulerStrategy,
} from "../types.js";
import { executionRootForProject, generatedDirForProject } from "../project.js";
import { compareTaskIds, fifoComparator, type ReadyOrderContext } from "./fifo.js";
import {
  ensureDir,
  formatDays,
  isRecord,
  isStringArray,
  readJson,
  toArtifactPath,
  toScheduleFilePath,
  writeJson,
} from "../shared.js";

function isStrategyOrder(value: unknown): boolean {
  return (
    isRecord(value) &&
    (typeof value.next_task_id === "string" || value.next_task_id === null) &&
    isStringArray(value.ordered_task_ids)
  );
}

function isReadyTaskView(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.schedule_file === "string" &&
    typeof value.fifo_rank === "number" &&
    typeof value.critical_first_rank === "number"
  );
}

function isReadySnapshot(value: unknown): value is ReadySnapshot {
  if (!isRecord(value)) return false;
  return (
    typeof value.schedule_path === "string" &&
    typeof value.execution_path === "string" &&
    typeof value.generated_dir === "string" &&
    typeof value.ready_count === "number" &&
    (value.default_strategy === "fifo" || value.default_strategy === "critical-first") &&
    isRecord(value.strategies) &&
    isStrategyOrder(value.strategies.fifo) &&
    isStrategyOrder(value.strategies["critical-first"]) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isReadyTaskView)
  );
}

// ready.json は exec refresh の生成物だが、途中終了や手編集で壊れることがある。
// 生の as で押し込むと利用側が "Cannot read properties of undefined" で落ちるため、
// 読み込み時にファイルパス付きで失敗させる。
export function readReadySnapshot(path: string): ReadySnapshot {
  const raw = readJson(path);
  if (!isReadySnapshot(raw))
    throw new Error(`Invalid ready.json: ${path}. Run: specdojo exec refresh`);
  return raw;
}

export function orderReadyIds(
  ready: string[],
  cpm: CpmResult | null,
  strategy: SchedulerStrategy,
  context?: ReadyOrderContext,
): string[] {
  const ordered = [...ready];
  if (ordered.length === 0) return ordered;

  if (strategy === "fifo" || !cpm) {
    ordered.sort(fifoComparator(context));
    return ordered;
  }

  ordered.sort((a, b) => {
    const an = cpm.nodes[a];
    const bn = cpm.nodes[b];
    if (an && bn) {
      if (an.slack !== bn.slack) return an.slack - bn.slack;
      if (an.es !== bn.es) return an.es - bn.es;
      return compareTaskIds(a, b);
    }
    if (an && !bn) return -1;
    if (!an && bn) return 1;
    return compareTaskIds(a, b);
  });

  return ordered;
}

export function buildReadySnapshot(
  projectPath: string,
  schedule: ScheduleIndex,
  ready: string[],
  cpm: CpmResult | null,
  events: ReadyOrderContext["events"] = [],
  initialTasks: ReadyOrderContext["initialTasks"] = {},
): ReadySnapshot {
  const context = { schedule, events, initialTasks };
  const fifo = orderReadyIds(ready, cpm, "fifo", context);
  const criticalFirst = orderReadyIds(ready, cpm, "critical-first", context);
  const fifoRank = new Map(fifo.map((id, idx) => [id, idx + 1]));
  const criticalRank = new Map(criticalFirst.map((id, idx) => [id, idx + 1]));
  const executionPath = executionRootForProject(projectPath);
  const generatedDir = generatedDirForProject(projectPath);

  const tasks = criticalFirst.map((id) => {
    const node = schedule.nodes.get(id);
    const cpmNode = cpm?.nodes[id];
    return {
      id,
      ...(node?.local_id ? { local_id: node.local_id } : {}),
      ...(node?.target_local_ids ? { target_local_ids: node.target_local_ids } : {}),
      ...(node?.phase_suffix ? { phase_suffix: node.phase_suffix } : {}),
      ...(node?.phase_set ? { phase_set: node.phase_set } : {}),
      ...(node?.phase_id ? { phase_id: node.phase_id } : {}),
      ...(node?.cycle !== undefined ? { cycle: node.cycle } : {}),
      ...(node?.iteration !== undefined ? { iteration: node.iteration } : {}),
      name: node?.name,
      owner: node?.owner,
      ...(node?.agent ? { agent: node.agent } : {}),
      schedule_file: node?.schedule_file ? toScheduleFilePath(projectPath, node.schedule_file) : "",
      fifo_rank: fifoRank.get(id) ?? 0,
      critical_first_rank: criticalRank.get(id) ?? 0,
      cpm: cpmNode
        ? {
            es: cpmNode.es,
            ef: cpmNode.ef,
            ls: cpmNode.ls,
            lf: cpmNode.lf,
            slack: cpmNode.slack,
          }
        : undefined,
      ...(node?.description ? { description: node.description } : {}),
    };
  });

  return {
    schedule_path: toArtifactPath(projectPath),
    execution_path: toArtifactPath(executionPath),
    generated_dir: toArtifactPath(generatedDir),
    ready_count: ready.length,
    default_strategy: "critical-first",
    strategies: {
      "critical-first": {
        next_task_id: criticalFirst[0] ?? null,
        ordered_task_ids: criticalFirst,
      },
      fifo: {
        next_task_id: fifo[0] ?? null,
        ordered_task_ids: fifo,
      },
    },
    tasks,
  };
}

export function writeReadyFiles(projectPath: string, readySnapshot: ReadySnapshot): void {
  const genDir = generatedDirForProject(projectPath);
  ensureDir(genDir);

  writeJson(join(genDir, "ready.json"), readySnapshot);

  const claimNext: ClaimNextSnapshot = {
    schedule_path: readySnapshot.schedule_path,
    execution_path: readySnapshot.execution_path,
    generated_dir: readySnapshot.generated_dir,
    default_strategy: readySnapshot.default_strategy,
    strategies: readySnapshot.strategies,
  };
  writeJson(join(genDir, "claim-next.json"), claimNext);

  const lines: string[] = [];
  lines.push(`# Ready Tasks`);
  lines.push("");
  lines.push(`- schedule_path: \`${readySnapshot.schedule_path}\``);
  lines.push(`- execution_path: \`${readySnapshot.execution_path}\``);
  lines.push(`- ready_count: \`${readySnapshot.ready_count}\``);
  lines.push(`- default_strategy: \`${readySnapshot.default_strategy}\``);
  lines.push("");
  lines.push(`## Claim Targets`);
  lines.push("");
  lines.push(`| strategy | next_task_id |`);
  lines.push(`|---|---|`);
  lines.push(
    `| critical-first | ${readySnapshot.strategies["critical-first"].next_task_id ? `\`${readySnapshot.strategies["critical-first"].next_task_id}\`` : "_none_"} |`,
  );
  lines.push(
    `| fifo | ${readySnapshot.strategies.fifo.next_task_id ? `\`${readySnapshot.strategies.fifo.next_task_id}\`` : "_none_"} |`,
  );
  lines.push("");

  if (!readySnapshot.tasks.length) {
    lines.push("_No ready tasks._");
    lines.push("");
  } else {
    lines.push(`## Ready Order (critical-first)`);
    lines.push("");
    lines.push(`| rank | id | artifact / phase | owner | slack | ES | schedule_file |`);
    lines.push(`|---:|---|---|---|---:|---:|---|`);
    for (const task of readySnapshot.tasks) {
      lines.push(
        `| ${task.critical_first_rank} | \`${task.id}\` | ${scheduleTaskContext(task).replaceAll("|", "\\|")} | ${task.owner ?? "-"} | ${task.cpm ? formatDays(task.cpm.slack) : "-"} | ${task.cpm ? formatDays(task.cpm.es) : "-"} | ${task.schedule_file || "-"} |`,
      );
    }
    lines.push("");
    lines.push(`## FIFO Order`);
    lines.push("");
    for (const id of readySnapshot.strategies.fifo.ordered_task_ids)
      lines.push(
        `- \`${id}\` (${scheduleTaskContext(readySnapshot.tasks.find((task) => task.id === id))})`,
      );
    lines.push("");
  }

  writeFileSync(join(genDir, "ready.md"), lines.join("\n"), "utf8");
}

export function selectNextTask(
  ready: string[],
  cpm: CpmResult | null,
  strategy: SchedulerStrategy,
  context?: ReadyOrderContext,
): string | null {
  return orderReadyIds(ready, cpm, strategy, context)[0] ?? null;
}

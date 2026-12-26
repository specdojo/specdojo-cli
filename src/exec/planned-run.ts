import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { isRunRecordPath } from "../shared/run-records.js";

// `exec plan` だけの run の印（PJR-V67A）。`exec run` も executor の起動前に止まると plan.md だけを
// 残すため、ファイルの有無では「まだ実行していない run」と「記録が欠けた run」を区別できない。
// そこで `exec plan` が plan の frontmatter に印を付け、result を作る時（実行の開始）に外す。

const PLANNED_RUN_STATE = "not_started";
const MARK_LINE = `  run_state: ${PLANNED_RUN_STATE}`;
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n(?=---(?:\r?\n|$))/;

function isPlanAlone(planPath: string): boolean {
  const entries = readdirSync(dirname(planPath));
  return entries.length === 1 && entries[0] === "plan.md" && lstatSync(planPath).isFile();
}

function hasMark(content: string): boolean {
  return readSpecdojoNamespace(content).run_state === PLANNED_RUN_STATE;
}

/** Mark a plan written by `exec plan` as not started. A run that has other records is left as is. */
export function markPlannedRun(planPath: string): void {
  if (!isRunRecordPath(planPath) || basename(planPath) !== "plan.md" || !isPlanAlone(planPath))
    return;
  const content = readFileSync(planPath, "utf8");
  if (hasMark(content)) return;
  writeFileSync(
    planPath,
    content.replace(FRONTMATTER, (block) => `${block}${MARK_LINE}\n`),
    "utf8",
  );
}

/** Remove the mark when a run starts from the plan. */
export function clearPlannedRunMark(planPath: string): void {
  if (!existsSync(planPath)) return;
  const content = readFileSync(planPath, "utf8");
  if (!hasMark(content)) return;
  writeFileSync(
    planPath,
    content.replace(FRONTMATTER, (block) => block.replace(/^ +run_state:.*\r?\n/m, "")),
    "utf8",
  );
}

/** Whether the run directory of `planPath` holds only a plan that `exec plan` marked. */
export function isPlannedRun(planPath: string): boolean {
  return existsSync(planPath) && isPlanAlone(planPath) && hasMark(readFileSync(planPath, "utf8"));
}

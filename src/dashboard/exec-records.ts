import { readFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import { executionRecordLink, listRunRecords } from "../exec/run-records.js";
import { load } from "../shared/yaml.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { dashboardTranslator } from "./messages/index.js";
import { dashboardTableRow, sanitizeDashboardCell } from "./shared.js";

export const EXEC_RECORDS_FILE = "exec-records.md";

export type ExecRecordRow = {
  stem: string;
  taskId?: string;
  mode?: string;
  status?: string;
  startedAt?: string;
  planFile?: string;
  resultFile?: string;
};

function readSpecdojoFrontmatter(filePath: string): Record<string, unknown> {
  try {
    const content = readFileSync(filePath, "utf8");
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) return {};
    const parsed: unknown = load(match[1]);
    if (typeof parsed !== "object" || parsed === null) return {};
    const specdojo: unknown = (parsed as Record<string, unknown>).specdojo;
    return typeof specdojo === "object" && specdojo !== null && !Array.isArray(specdojo)
      ? (specdojo as Record<string, unknown>)
      : {};
  } catch {
    // 壊れた frontmatter の記録も一覧から辿れるよう、属性なしの行として残す。
    return {};
  }
}

function frontmatterText(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

// 記録を run 単位でまとめる。
// 並びは開始日時の新しい順、開始日時が無いものは後ろに stem 順で置く。
// 読めない置き場は `onUnreadable` へ渡して飛ばし、ほかの記録を残す。
export function collectExecRecords(
  execPath: string,
  onUnreadable?: (path: string, error: unknown) => void,
): ExecRecordRow[] {
  const rows = new Map<string, ExecRecordRow>();
  const rowFor = (stem: string): ExecRecordRow => {
    const existing = rows.get(stem);
    if (existing) return existing;
    const created: ExecRecordRow = { stem };
    rows.set(stem, created);
    return created;
  };

  for (const path of listRunRecords(dirname(execPath), "plan", onUnreadable)) {
    const row = rowFor(relative(dirname(execPath), dirname(path)).replaceAll("\\", "/"));
    const fm = readSpecdojoFrontmatter(path);
    row.planFile = relative(execPath, path).replaceAll("\\", "/");
    row.taskId ??= frontmatterText(fm.task_id);
    row.mode ??= frontmatterText(fm.mode);
  }

  // 同じ置き場の 2 回目の走査なので、読めないものは重ねて知らせない。
  const ignore = onUnreadable && (() => undefined);
  for (const path of listRunRecords(dirname(execPath), "result", ignore)) {
    const row = rowFor(relative(dirname(execPath), dirname(path)).replaceAll("\\", "/"));
    const fm = readSpecdojoFrontmatter(path);
    row.resultFile = relative(execPath, path).replaceAll("\\", "/");
    row.taskId = frontmatterText(fm.task_id) ?? row.taskId;
    row.mode = frontmatterText(fm.mode) ?? row.mode;
    row.status = frontmatterText(fm.status);
    row.startedAt = frontmatterText(fm.started_at);
  }

  return [...rows.values()].sort((a, b) => {
    if (a.startedAt && b.startedAt && a.startedAt !== b.startedAt) {
      return a.startedAt < b.startedAt ? 1 : -1;
    }
    if (a.startedAt && !b.startedAt) return -1;
    if (!a.startedAt && b.startedAt) return 1;
    return a.stem.localeCompare(b.stem);
  });
}

function execRecordLink(dir: "plans" | "results", file: string | undefined, label: string): string {
  return file
    ? `[${label}](${executionRecordLink(file, dir === "plans" ? "plan" : "result")})`
    : "-";
}

export function buildExecRecordsMarkdown(
  projectId: string,
  rows: ExecRecordRow[],
  locale?: OutputLocale,
  noticeLines: readonly string[] = [],
): string {
  const t = dashboardTranslator(locale);
  const lines: string[] = [
    `# ${t("execRecords.title")}`,
    "",
    `- project_id: \`${projectId}\``,
    `- ${t("common.regenerate")}: \`specdojo dashboard build --project ${projectId}\``,
    "",
    `> ${t("execRecords.banner", { command: "specdojo dashboard build" })}`,
    "",
  ];

  if (rows.length === 0) {
    lines.push(...(noticeLines.length > 0 ? noticeLines : [`- ${t("execRecords.none")}`]));
    return lines.join("\n");
  }

  lines.push(`- ${t("common.count")}: ${rows.length}`, ...noticeLines, "");
  lines.push(
    dashboardTableRow([t("column.startedAt"), "task", "mode", "status", "plan", "result"]),
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const row of rows) {
    const task = row.taskId ? `\`${sanitizeDashboardCell(row.taskId)}\`` : "-";
    const mode = row.mode ? `\`${sanitizeDashboardCell(row.mode)}\`` : "-";
    const status = row.status ? `\`${sanitizeDashboardCell(row.status)}\`` : "-";
    lines.push(
      `| ${row.startedAt ? sanitizeDashboardCell(row.startedAt) : "-"} | ${task} | ${mode} | ${status} | ${execRecordLink("plans", row.planFile, "plan")} | ${execRecordLink("results", row.resultFile, "result")} |`,
    );
  }
  return lines.join("\n");
}

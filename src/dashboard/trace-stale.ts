// Dashboard lines for documents whose evidence changed since they were checked (PJR-3D3D).
import { traceStale, type TraceStaleReport } from "../trace/stale.js";
import { sanitizeDashboardCell } from "./shared.js";

/** Lines of the subsection; `report` is injectable for tests, otherwise trace stale runs. */
export function renderTraceStaleLines(opts: {
  rootDir?: string;
  projectId: string;
  report?: TraceStaleReport;
}): string[] {
  const lines = ["### 根拠が変わった文書", ""];
  let report = opts.report;
  if (!report) {
    if (!opts.rootDir) return [];
    try {
      report = traceStale({ rootDir: opts.rootDir, project: opts.projectId });
    } catch (error) {
      // A project without catalog_path has no evidence to compare; the section is omitted.
      const message = error instanceof Error ? error.message : String(error);
      if (/no catalog_path/u.test(message)) return [];
      lines.push(`- 取得できなかった: \`${sanitizeDashboardCell(message).replace(/`/gu, "'")}\``);
      lines.push("");
      return lines;
    }
  }
  lines.push(
    `- 件数: 根拠が変わった ${report.stale.length}、照らした ${report.checked}、記録なし ${report.noBaseline.length}、比べられない ${report.unavailable.length}`,
    `- 確かめ方: \`specdojo trace stale --project ${opts.projectId}\`。毎晩の一覧は \`execution/reports/trace-stale/\` の朝報告に出る`,
    "",
  );
  if (report.stale.length === 0) return lines;
  lines.push("| 成果物 | 記録の時刻 | 手段 | 変わった根拠 |");
  lines.push("| --- | --- | --- | ---: |");
  for (const document of report.stale) {
    lines.push(
      `| \`${sanitizeDashboardCell(document.path)}\` | \`${document.baseline.recorded_at}\` | \`${document.baseline.method}\` | ${document.evidence.length} |`,
    );
  }
  lines.push("");
  return lines;
}

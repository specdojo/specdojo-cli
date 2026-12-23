// Dashboard lines for documents whose evidence changed since they were checked (PJR-3D3D).
import { traceStale, type TraceStaleReport } from "../trace/stale.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { dashboardTranslator } from "./messages/index.js";
import { dashboardTableRow, sanitizeDashboardCell } from "./shared.js";

/** Lines of the subsection; `report` is injectable for tests, otherwise trace stale runs. */
export function renderTraceStaleLines(opts: {
  rootDir?: string;
  projectId: string;
  report?: TraceStaleReport;
  locale?: OutputLocale;
}): string[] {
  const t = dashboardTranslator(opts.locale);
  const lines = [`### ${t("traceStale.heading")}`, ""];
  let report = opts.report;
  if (!report) {
    if (!opts.rootDir) return [];
    try {
      report = traceStale({ rootDir: opts.rootDir, project: opts.projectId });
    } catch (error) {
      // A project without catalog_path has no evidence to compare; the section is omitted.
      const message = error instanceof Error ? error.message : String(error);
      if (/no catalog_path/u.test(message)) return [];
      lines.push(
        `- ${t("traceStale.unavailable")}: \`${sanitizeDashboardCell(message).replace(/`/gu, "'")}\``,
      );
      lines.push("");
      return lines;
    }
  }
  const counts = t("traceStale.counts", {
    stale: report.stale.length,
    checked: report.checked,
    noBaseline: report.noBaseline.length,
    unavailable: report.unavailable.length,
  });
  const howToCheck = t("traceStale.howToCheck", {
    command: `specdojo trace stale --project ${opts.projectId}`,
  });
  lines.push(`- ${counts}`);
  if (report.skippedCatalogs.length > 0) {
    lines.push(
      `- ${t("traceStale.skippedCatalogs", {
        count: report.skippedCatalogs.length,
        files: report.skippedCatalogs.map((entry) => `\`${entry.path}\``).join(", "),
      })}`,
    );
  }
  lines.push(`- ${howToCheck}`, "");
  if (report.stale.length === 0) return lines;
  lines.push(
    dashboardTableRow([
      t("column.deliverable"),
      t("column.recordedAt"),
      t("column.method"),
      t("column.changedEvidence"),
    ]),
  );
  lines.push("| --- | --- | --- | ---: |");
  for (const document of report.stale) {
    lines.push(
      `| \`${sanitizeDashboardCell(document.path)}\` | \`${document.baseline.recorded_at}\` | \`${document.baseline.method}\` | ${document.evidence.length} |`,
    );
  }
  lines.push("");
  return lines;
}

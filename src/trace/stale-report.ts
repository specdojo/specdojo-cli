// Morning report of trace stale (PJR-3D3D): the nightly routine writes the list of documents whose
// evidence changed since they were last checked, next to the other morning reports.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OutputLocale } from "../shared/output-locale.js";
import { reportStamp } from "../shared/record-names.js";
import { getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
import { traceTranslator } from "./messages/index.js";
import type { TraceStaleReport } from "./stale.js";

function evidenceLine(evidence: TraceStaleReport["stale"][number]["evidence"][number]): string {
  const target = evidence.symbol
    ? `\`${evidence.path}\` (\`${evidence.symbol}\`)`
    : `\`${evidence.path}\``;
  const commits = evidence.commits.map((commit) => `\`${commit.hash}\``).join(" ");
  return `${evidence.change}: ${target}${commits ? ` ${commits}` : ""}`;
}

/** Markdown morning report: a list (not a table) so it passes lint:md without formatting. */
export function renderTraceStaleMarkdown(opts: {
  projectId: string;
  report: TraceStaleReport;
  generatedAt: string;
  /** Stripped from messages so a committed report does not carry the checkout location. */
  rootDir?: string;
  /** Language of the fixed text (`output_locale`); `ja` when omitted. */
  locale?: OutputLocale;
}): string {
  const { report } = opts;
  const t = traceTranslator(opts.locale);
  const command = `specdojo trace stale --project ${opts.projectId} --report`;
  const counts = t("staleReport.counts", {
    checked: report.checked,
    stale: report.stale.length,
    noBaseline: report.noBaseline.length,
    notCreated: report.notCreated.length,
    unavailable: report.unavailable.length,
  });
  const stamp = reportStamp(opts.generatedAt);
  const lines = [
    "---",
    "specdojo:",
    `  id: ${opts.projectId}:trace-stale-report-${stamp.toLowerCase()}`,
    "  type: project",
    "  status: draft",
    "  rulebook: none",
    "---",
    "",
    `# ${t("staleReport.title", { date: opts.generatedAt.slice(0, 10) })}`,
    "",
    `- ${t("staleReport.createdAt", { time: opts.generatedAt })}`,
    `- ${t("staleReport.command", { command })}`,
    `- ${counts}`,
    "",
    `## 1. ${t("staleReport.staleHeading")}`,
    "",
  ];
  if (report.stale.length === 0) {
    lines.push(`- ${t("staleReport.none")}`, "");
  } else {
    for (const document of report.stale) {
      const summary = t("staleReport.document", {
        path: document.path,
        id: document.localId,
        recordedAt: document.baseline.recorded_at,
        method: document.baseline.method,
      });
      lines.push(`- ${summary}`);
      for (const evidence of document.evidence) lines.push(`  - ${evidenceLine(evidence)}`);
    }
    const nextStep = t("staleReport.nextStep", {
      command: "specdojo trace confirm <path> --reason <text> --by <name>",
    });
    lines.push("", nextStep, "");
  }
  // Messages may hold `<repo>:<path>`; inline code keeps them from reading as HTML.
  const problemLine = (path: string, message: string): string => {
    const text = opts.rootDir ? message.split(`${opts.rootDir}/`).join("") : message;
    return `- \`${path}\`: \`${text.replace(/\r?\n/gu, " ").replace(/`/gu, "'")}\``;
  };
  const problems = [
    {
      heading: t("staleReport.unavailableHeading"),
      lines: report.unavailable.map((entry) => problemLine(entry.path, entry.message)),
    },
    {
      heading: t("staleReport.skippedCatalogsHeading"),
      lines: report.skippedCatalogs.map((entry) => problemLine(entry.path, entry.reason)),
    },
  ].filter((section) => section.lines.length > 0);
  for (const [index, section] of problems.entries()) {
    lines.push(`## ${index + 2}. ${section.heading}`, "", ...section.lines, "");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Write the morning report under `<execution>/reports/trace-stale/` and return its path. */
export function writeTraceStaleReport(opts: {
  rootDir: string;
  projectId: string;
  report: TraceStaleReport;
  now?: Date;
  locale?: OutputLocale;
}): string {
  const project = loadConfig(opts.rootDir).config?.projects[opts.projectId];
  if (!project) throw new Error(`Unknown project: ${opts.projectId}`);
  const generatedAt = (opts.now ?? new Date()).toISOString();
  const directory = join(opts.rootDir, getProjectExecutionPath(project), "reports", "trace-stale");
  mkdirSync(directory, { recursive: true });
  const path = join(directory, `trace-stale-${reportStamp(generatedAt)}.md`);
  writeFileSync(
    path,
    renderTraceStaleMarkdown({
      projectId: opts.projectId,
      report: opts.report,
      generatedAt,
      rootDir: opts.rootDir,
      ...(opts.locale ? { locale: opts.locale } : {}),
    }),
    "utf8",
  );
  return path;
}

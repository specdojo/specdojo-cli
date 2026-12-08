// Morning report of trace stale (PJR-3D3D): the nightly routine writes the list of documents whose
// evidence changed since they were last checked, next to the other morning reports.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { reportStamp } from "../shared/record-names.js";
import { getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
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
}): string {
  const { report } = opts;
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
    `# 根拠が変わった文書 朝報告 ${opts.generatedAt.slice(0, 10)}`,
    "",
    `- 作成: \`${opts.generatedAt}\``,
    `- コマンド: \`specdojo trace stale --project ${opts.projectId} --report\``,
    `- 件数: 照らした ${report.checked}、根拠が変わった ${report.stale.length}、記録なし ${report.noBaseline.length}、未作成 ${report.notCreated.length}、比べられない ${report.unavailable.length}`,
    "",
    "## 1. 根拠が変わった文書",
    "",
  ];
  if (report.stale.length === 0) {
    lines.push("- ありません", "");
  } else {
    for (const document of report.stale) {
      lines.push(
        `- \`${document.path}\`（\`${document.localId}\`）: 記録 \`${document.baseline.recorded_at}\`（\`${document.baseline.method}\`）`,
      );
      for (const evidence of document.evidence) lines.push(`  - ${evidenceLine(evidence)}`);
    }
    lines.push(
      "",
      "文書を直して grade するか、直さなくてよいときは `specdojo trace confirm <path> --reason <text> --by <name>` で記録を更新する。",
      "",
    );
  }
  if (report.unavailable.length > 0) {
    lines.push("## 2. 比べられない文書", "");
    for (const entry of report.unavailable) {
      // Messages may hold `<repo>:<path>`; inline code keeps them from reading as HTML.
      const message = (
        opts.rootDir ? entry.message.split(`${opts.rootDir}/`).join("") : entry.message
      )
        .replace(/\r?\n/gu, " ")
        .replace(/`/gu, "'");
      lines.push(`- \`${entry.path}\`: \`${message}\``);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Write the morning report under `<execution>/reports/trace-stale/` and return its path. */
export function writeTraceStaleReport(opts: {
  rootDir: string;
  projectId: string;
  report: TraceStaleReport;
  now?: Date;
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
    }),
    "utf8",
  );
  return path;
}

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { resolveProjectPaths } from "../exec/project.js";
import { gitEnvironment } from "../shared/git-environment.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { reportStamp } from "../shared/record-names.js";
import { npmExecutable, platformSpawn, platformSpawnOptions } from "../shared/platform-spawn.js";
import {
  getOutputLocale,
  getProjectRepos,
  loadConfig,
  requireRepoRoot,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { orchestratorTranslator } from "./messages/index.js";

export type FailedIntegrationTest = {
  file: string;
  name: string;
  message: string;
};

export type IntegrationTestSummary = {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  failures: FailedIntegrationTest[];
};

const MAX_MESSAGE_LENGTH = 600;
const MAX_OUTPUT_TAIL = 4000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The fixed argv for the full integration suite. Vitest writes the JSON report to `jsonPath`. */
export function integrationTestArgs(jsonPath: string): string[] {
  return [
    "run",
    "test:integration",
    "--",
    "--reporter=default",
    "--reporter=json",
    `--outputFile.json=${jsonPath}`,
  ];
}

function summarizeMessage(messages: unknown): string {
  const text = Array.isArray(messages)
    ? messages.filter((item): item is string => typeof item === "string").join("\n")
    : "";
  const firstLines = text
    .replace(/\u001b\[[0-9;]*m/gu, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" / ");
  return firstLines.length > MAX_MESSAGE_LENGTH
    ? `${firstLines.slice(0, MAX_MESSAGE_LENGTH)}…`
    : firstLines;
}

/** Reads a Vitest JSON report. Throws when the report is not a Vitest result. */
export function parseVitestJsonReport(text: string, root = ""): IntegrationTestSummary {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || !Array.isArray(parsed.testResults))
    throw new Error("Vitest JSON report has no testResults");
  const summary: IntegrationTestSummary = {
    total: 0,
    passed: 0,
    failed: 0,
    skipped: 0,
    failures: [],
  };
  for (const file of parsed.testResults) {
    if (!isRecord(file)) continue;
    const fileName =
      typeof file.name === "string" ? relative(root, file.name).split("\\").join("/") : "-";
    const assertions = Array.isArray(file.assertionResults) ? file.assertionResults : [];
    for (const raw of assertions) {
      if (!isRecord(raw)) continue;
      summary.total += 1;
      if (raw.status === "passed") summary.passed += 1;
      else if (raw.status === "failed") {
        summary.failed += 1;
        summary.failures.push({
          file: fileName,
          name: typeof raw.fullName === "string" ? raw.fullName : String(raw.title ?? "-"),
          message: summarizeMessage(raw.failureMessages),
        });
      } else summary.skipped += 1;
    }
    // A file that failed to load has no assertions but a failed status.
    if (file.status === "failed" && assertions.length === 0) {
      summary.total += 1;
      summary.failed += 1;
      summary.failures.push({
        file: fileName,
        name: "(test file failed to run)",
        message: typeof file.message === "string" ? summarizeMessage([file.message]) : "",
      });
    }
  }
  return summary;
}

function cell(value: string): string {
  // Escape the escape character too: an input \| must not turn into an unescaped table separator.
  return value.replace(/[\\|]/gu, "\\$&").replace(/\r?\n/gu, " ");
}

function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6);
    width += isWide ? 2 : 1;
  }
  return width;
}

// Pads columns the way Prettier does so the report passes `npm run lint:md`.
function alignedTable(header: string[], rows: string[][]): string {
  const widths = header.map((title, column) =>
    Math.max(3, displayWidth(title), ...rows.map((row) => displayWidth(row[column] ?? ""))),
  );
  const line = (cells: string[]) =>
    `| ${cells.map((value, column) => value + " ".repeat(widths[column]! - displayWidth(value))).join(" | ")} |`;
  return [
    line(header),
    `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`,
    ...rows.map(line),
  ].join("\n");
}

export type NightlyIntegrationReportOptions = {
  projectId: string;
  startedAt: string;
  completedAt: string;
  exitCode: number;
  summary?: IntegrationTestSummary;
  outputTail?: string;
  /** Declared repository whose suite ran; omitted for the project repository. */
  repo?: string;
};

export function renderNightlyIntegrationReport(
  options: NightlyIntegrationReportOptions,
  locale?: OutputLocale,
): string {
  const t = orchestratorTranslator(locale);
  const stamp = reportStamp(options.startedAt);
  const { summary } = options;
  const result = options.exitCode === 0 ? "success" : "failure";
  const repoLine = options.repo ? `\n- ${t("integration.repo", { repo: options.repo })}` : "";
  const counts = summary
    ? t("integration.counts", {
        total: summary.total,
        passed: summary.passed,
        failed: summary.failed,
        skipped: summary.skipped,
      })
    : t("integration.noCounts");
  const failureSection = summary?.failures.length
    ? `## 2. ${t("integration.failedTests")}

${alignedTable(
  [t("integration.column.file"), t("integration.column.test"), t("integration.column.message")],
  summary.failures.map((item) => [`\`${cell(item.file)}\``, cell(item.name), cell(item.message)]),
)}
`
    : "";
  const tailSection =
    options.exitCode !== 0 && (!summary || summary.failures.length === 0)
      ? `## 2. ${t("integration.outputTail")}

\`\`\`text
${(options.outputTail ?? "").slice(-MAX_OUTPUT_TAIL).replace(/```/gu, "'''")}
\`\`\`
`
      : "";
  return `---
specdojo:
  id: ${options.projectId}:nightly-integration-tests-report-${stamp.toLowerCase()}
  type: project
  status: draft
  rulebook: none
---

# ${t("integration.title", { date: options.startedAt.slice(0, 10) })}

- ${t("report.started")}: \`${options.startedAt}\`
- ${t("report.completed")}: \`${options.completedAt}\`
- ${t("integration.result", { result, exitCode: options.exitCode })}
- ${t("integration.command", { command: "npm run test:integration" })}${repoLine}
- ${counts}

## 1. ${t("report.summary")}

${result === "success" ? t("integration.success") : t("integration.failure")}

${failureSection}${tailSection}`
    .replace(/\n{3,}/gu, "\n\n")
    .trimEnd()
    .concat("\n");
}

/**
 * Directory whose `npm run test:integration` the command runs. Without `repoName` it is the
 * SpecDojo root (the project repository); with it, the declared repository of the project, so a
 * project repository separated from the product runs the product's suite.
 */
export function resolveIntegrationTestRoot(
  projectId: string,
  repoName: string | undefined,
  rootDir: string = specdojoRootDir(),
): string {
  if (!repoName) return rootDir;
  const project = loadConfig(rootDir).config?.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  const repo = getProjectRepos(project).find((candidate) => candidate.name === repoName);
  if (!repo) throw new Error(`--repo ${repoName} is not declared in projects.${projectId}.repos`);
  return requireRepoRoot(rootDir, repo);
}

async function runIntegrationSuite(
  jsonPath: string,
  cwd: string,
): Promise<{ code: number; outputTail: string }> {
  return await new Promise((resolveRun, reject) => {
    const invocation = platformSpawn(npmExecutable(), integrationTestArgs(jsonPath));
    const child = spawn(invocation.command, invocation.args, {
      cwd,
      ...platformSpawnOptions(invocation),
      env: gitEnvironment(),
      stdio: "pipe",
    });
    let tail = "";
    const collect = (stream: NodeJS.WriteStream) => (chunk: Buffer) => {
      const text = chunk.toString();
      tail = (tail + text).slice(-MAX_OUTPUT_TAIL * 2);
      stream.write(text);
    };
    child.stdout.on("data", collect(process.stdout));
    child.stderr.on("data", collect(process.stderr));
    child.once("error", reject);
    child.once("close", (code) => resolveRun({ code: code ?? 1, outputTail: tail }));
  });
}

/** `specdojo orchestrator integration-tests` に渡されたオプション。 */
export type NightlyIntegrationTestsOptions = {
  project?: string;
  scheduledAt?: string;
  repo?: string;
};

/** `specdojo orchestrator integration-tests` の本体。統合テストを流し、朝の報告を書く。 */
export async function runNightlyIntegrationTests(
  options: NightlyIntegrationTestsOptions,
): Promise<void> {
  const workDirectory = mkdtempSync(join(tmpdir(), "specdojo-integration-"));
  try {
    const resolved = resolveProjectPaths({ project: options.project });
    const projectId = resolved.projectId ?? options.project ?? "project";
    const locale = getOutputLocale(loadConfig().config);
    const suiteRoot = resolveIntegrationTestRoot(projectId, options.repo);
    const startedAt = new Date().toISOString();
    const jsonPath = join(workDirectory, "vitest.json");
    const { code, outputTail } = await runIntegrationSuite(jsonPath, suiteRoot);
    let summary: IntegrationTestSummary | undefined;
    if (existsSync(jsonPath)) {
      try {
        summary = parseVitestJsonReport(readFileSync(jsonPath, "utf8"), suiteRoot);
      } catch (error) {
        process.stderr.write(
          `[integration-tests] cannot read the Vitest report: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
    const exitCode = code === 0 && summary && summary.failed > 0 ? 1 : code;
    const reportsPath = join(resolved.executionPath, "reports", "nightly-integration-tests");
    mkdirSync(reportsPath, { recursive: true });
    const reportPath = join(reportsPath, `nightly-integration-tests-${reportStamp(startedAt)}.md`);
    writeFileSync(
      reportPath,
      renderNightlyIntegrationReport(
        {
          projectId,
          startedAt,
          completedAt: new Date().toISOString(),
          exitCode,
          ...(summary ? { summary } : {}),
          outputTail,
          ...(options.repo ? { repo: options.repo } : {}),
        },
        locale,
      ),
      "utf8",
    );
    process.stdout.write(
      `[integration-tests] morning report: ${relative(specdojoRootDir(), reportPath)}\n`,
    );
    process.exitCode = exitCode === 0 ? 0 : 1;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

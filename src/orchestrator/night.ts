import { registerDependencyBlockReason } from "../register/dependency.js";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { resolveProjectPaths } from "../exec/project.js";
import { loadRegisterItems, resolveRegisterPaths, type PjrItem } from "../register/register.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { OUTPUT_LOCALES, type OutputLocale } from "../shared/output-locale.js";
import { reportStamp } from "../shared/record-names.js";
import { orchestratorTranslator } from "./messages/index.js";

export type NightRunOutcome = {
  id: string;
  outcome: "success" | "failure" | "skipped";
  transition: "done" | "waiting" | "review" | "none";
  reason?: string;
};

export function selectApprovedNightItems(items: readonly PjrItem[], limit: number): PjrItem[] {
  return items
    .filter(
      (item) =>
        item.autopilot === "approved" &&
        (item.type === "todo" || item.type === "issue") &&
        item.status === "open",
    )
    .sort((a, b) => (a.id === b.id ? 0 : a.id < b.id ? -1 : 1))
    .slice(0, limit);
}

export function parseRegisterRunSummary(output: string): NightRunOutcome[] {
  const results: NightRunOutcome[] = [];
  for (const line of output.split(/\r?\n/u)) {
    const match = line.match(
      /^\s+(PJR-[0-9A-Z]{4})\s+(success|failure|skipped)\s+transition=(done|waiting|review|none)\s+commit=.*?(?:\s{2}reason=(.*))?$/u,
    );
    if (!match) continue;
    results.push({
      id: match[1],
      outcome: match[2] as NightRunOutcome["outcome"],
      transition: match[3] as NightRunOutcome["transition"],
      ...(match[4]?.trim() ? { reason: match[4].trim() } : {}),
    });
  }
  return results;
}

export function consecutiveFailureCount(
  previous: number,
  outcomes: readonly NightRunOutcome[],
): number {
  let count = previous;
  for (const outcome of outcomes) {
    if (outcome.outcome === "failure") count += 1;
    else if (outcome.outcome === "success") count = 0;
  }
  return count;
}

export function requiresDerivedApproval(outcome: NightRunOutcome): boolean {
  if (outcome.outcome !== "failure") return false;
  // i18n-exempt: agent が書いた理由を読み取る語。設定の言語によらず両方の言語を受け、出力しない。
  return /protected|agent-config-write|git-state|\b(?:tag|push|publish)\b|CHANGELOG|scope|範囲|承認/iu.test(
    outcome.reason ?? "",
  );
}

function positiveInteger(value: string, option: string): number {
  if (!/^[1-9]\d*$/u.test(value)) throw new Error(`${option} must be a positive integer: ${value}`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${option} is too large: ${value}`);
  return parsed;
}

function safeCell(value: string | undefined): string {
  return (value?.trim() || "-").replaceAll("|", "\\|").replace(/\r?\n/gu, " ");
}

export function renderNightReport(
  options: {
    projectId: string;
    startedAt: string;
    completedAt: string;
    selected: readonly PjrItem[];
    outcomes: readonly NightRunOutcome[];
    approvalIssues: ReadonlyMap<string, string>;
    stopReason?: string;
  },
  locale?: OutputLocale,
): string {
  const t = orchestratorTranslator(locale);
  const stamp = reportStamp(options.startedAt).toLowerCase();
  const byId = new Map(options.outcomes.map((outcome) => [outcome.id, outcome]));
  const rows = options.selected.map((item) => {
    const outcome = byId.get(item.id);
    return `| ${item.id} | ${outcome?.outcome ?? "skipped"} | ${outcome?.transition ?? "none"} | ${safeCell(outcome?.reason)} |`;
  });
  const closed = options.outcomes
    .filter((item) => item.transition === "done")
    .map((item) => item.id);
  const waiting = options.outcomes
    .filter((item) => item.transition === "waiting")
    .map((item) => item.id);
  const approvals = [...options.approvalIssues].map(([source, created]) =>
    t("night.approval", { created, source }),
  );
  const list = (values: readonly string[]) =>
    values.length > 0 ? values.join(t("common.listSeparator")) : t("common.none");
  const columns = [
    t("night.column.item"),
    t("night.column.outcome"),
    t("night.column.transition"),
    t("night.column.reason"),
  ];
  return `---
specdojo:
  id: ${options.projectId}:night-orchestrator-report-${stamp}
  type: project
  status: draft
  rulebook: none
---

# ${t("night.title", { date: options.startedAt.slice(0, 10) })}

- ${t("report.started")}: \`${options.startedAt}\`
- ${t("report.completed")}: \`${options.completedAt}\`
- ${t("night.stopReason", { reason: safeCell(options.stopReason) })}

## 1. ${t("report.summary")}

- close: ${list(closed)}
- \`waiting\`: ${list(waiting)}
- ${t("night.approvals", { items: list(approvals) })}

## 2. ${t("night.results")}

| ${columns.join(" | ")} |
| ---- | ---- | ---- | ---- |
${rows.join("\n") || `| - | skipped | none | ${t("night.empty")} |`}
`;
}

type CapturedResult = { code: number; stdout: string; stderr: string };
const MAX_CAPTURED_OUTPUT = 2 * 1024 * 1024;

function appendOutputTail(current: string, chunk: string): string {
  const combined = current + chunk;
  return combined.length <= MAX_CAPTURED_OUTPUT
    ? combined
    : combined.slice(combined.length - MAX_CAPTURED_OUTPUT);
}

async function runCaptured(command: string, args: string[]): Promise<CapturedResult> {
  return await new Promise((resolveRun, reject) => {
    const child = spawn(command, args, {
      cwd: specdojoRootDir(),
      env: gitEnvironment(),
      stdio: "pipe",
    }) as ChildProcessWithoutNullStreams;
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      stdout = appendOutputTail(stdout, text);
      process.stdout.write(text);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      stderr = appendOutputTail(stderr, text);
      process.stderr.write(text);
    });
    child.once("error", reject);
    child.once("close", (code) => resolveRun({ code: code ?? 1, stdout, stderr }));
  });
}

function cliInvocation(args: string[]): [string, string[]] {
  const entry = process.argv[1];
  if (!entry) throw new Error("Cannot resolve the current specdojo CLI entry point.");
  return [process.execPath, [entry, ...args]];
}

/** 承認待ちの項目の題と説明。 */
export function derivedApprovalText(
  id: string,
  reason: string,
  locale?: OutputLocale,
): { title: string; description: string } {
  const t = orchestratorTranslator(locale);
  return {
    title: t("night.approvalTitle", { id }),
    description: t("night.approvalDescription", { id, reason }),
  };
}

/** `id` から起票した承認待ちの題か。設定の言語を変えた後も二重に起票しないよう、両方の言語を見る。 */
export function isDerivedApprovalTitle(title: string, id: string): boolean {
  return OUTPUT_LOCALES.some((locale) =>
    title.startsWith(orchestratorTranslator(locale)("night.approvalTitle", { id })),
  );
}

async function addDerivedApprovalIssue(
  projectId: string,
  item: PjrItem,
  reason: string,
  locale: OutputLocale,
): Promise<string> {
  const { title, description } = derivedApprovalText(item.id, reason, locale);
  const [command, args] = cliInvocation([
    "register",
    "add",
    "--project",
    projectId,
    "--type",
    "issue",
    "--title",
    title,
    "--description",
    description,
    "--priority",
    item.priority,
    "--owner",
    item.owner,
    "--from",
    item.id,
    "--topic",
    `night-approval-${item.id.toLowerCase()}`,
    "--by",
    "night-orchestrator",
    "--reason",
    "approved night run requires human authorization",
  ]);
  const result = await runCaptured(command, args);
  if (result.code !== 0) throw new Error(`Failed to create derived approval for ${item.id}.`);
  const created = result.stdout.match(/\(added (PJR-[0-9A-Z]{4})\)/u)?.[1];
  if (!created) throw new Error(`Could not read the derived approval ID for ${item.id}.`);
  return created;
}

/** `specdojo orchestrator night` に渡されたオプション。 */
export type NightOrchestratorOptions = {
  project?: string;
  maxItems: string;
  parallel: string;
  maxConsecutiveFailures: string;
  onRateLimit?: string;
  fallbackExecutorBy?: string;
  scheduledAt?: string;
  dryRun?: boolean;
};

/** `specdojo orchestrator night` の本体。承認済みの項目を流し、朝の報告を書く。 */
export async function runNightOrchestrator(opts: NightOrchestratorOptions): Promise<void> {
  try {
    const maxItems = positiveInteger(opts.maxItems, "--max-items");
    const parallel = positiveInteger(opts.parallel, "--parallel");
    const maxFailures = positiveInteger(opts.maxConsecutiveFailures, "--max-consecutive-failures");
    if (
      opts.onRateLimit !== undefined &&
      !["stop", "wait", "fallback"].includes(opts.onRateLimit)
    ) {
      throw new Error('--on-rate-limit must be "stop", "wait", or "fallback".');
    }
    const resolved = resolveProjectPaths({ project: opts.project });
    const projectId = resolved.projectId ?? opts.project;
    if (!projectId) throw new Error("orchestrator night requires --project <id>.");
    const locale = getOutputLocale(loadConfig().config);
    const items = loadRegisterItems(resolveRegisterPaths({ project: projectId })).map(
      (view) => view.item,
    );
    const registerPaths = resolveRegisterPaths({ project: projectId });
    const dependencyOutcomes: NightRunOutcome[] = [];
    const dependencyItems: PjrItem[] = [];
    const selected = selectApprovedNightItems(items, Number.MAX_SAFE_INTEGER)
      .filter((item) => {
        const reason = registerDependencyBlockReason(registerPaths, item);
        if (!reason) return true;
        process.stdout.write(`[night] skipping ${item.id}: ${reason}\n`);
        dependencyItems.push(item);
        dependencyOutcomes.push({
          id: item.id,
          outcome: "skipped",
          transition: "none",
          reason,
        });
        return false;
      })
      .slice(0, maxItems);
    process.stdout.write(
      `[night] approved queue (${selected.length}/${maxItems}): ${selected.map((item) => item.id).join(", ") || "none"}\n`,
    );
    if (opts.dryRun) return;

    const startedAt = opts.scheduledAt
      ? new Date(opts.scheduledAt).toISOString()
      : new Date().toISOString();
    const outcomes: NightRunOutcome[] = [...dependencyOutcomes];
    const approvalIssues = new Map<string, string>();
    let consecutiveFailures = 0;
    let stopReason: string | undefined;
    for (let offset = 0; offset < selected.length; offset += parallel) {
      const current = new Map(loadRegisterItems(registerPaths).map((view) => [view.id, view.item]));
      const wave = selected.slice(offset, offset + parallel).filter((item) => {
        const reason = registerDependencyBlockReason(registerPaths, current.get(item.id) ?? item);
        if (!reason) return true;
        outcomes.push({ id: item.id, outcome: "skipped", transition: "none", reason });
        process.stdout.write(`[night] skipping ${item.id}: ${reason}\n`);
        return false;
      });
      if (wave.length === 0) continue;
      const [command, args] = cliInvocation([
        "exec",
        "run",
        "--project",
        projectId,
        "--register",
        ...wave.map((item) => item.id),
        "--worktree",
        "--post-review",
        "--parallel",
        String(parallel),
        "--on-failure",
        "continue",
        ...(opts.onRateLimit ? ["--on-rate-limit", opts.onRateLimit] : []),
        ...(opts.fallbackExecutorBy ? ["--fallback-executor-by", opts.fallbackExecutorBy] : []),
      ]);
      const result = await runCaptured(command, args);
      const parsed = parseRegisterRunSummary(result.stdout);
      const parsedById = new Map(parsed.map((outcome) => [outcome.id, outcome]));
      const waveOutcomes = wave.map(
        (item): NightRunOutcome =>
          parsedById.get(item.id) ?? {
            id: item.id,
            outcome: "failure",
            transition: "waiting",
            reason: `exec run ended with code ${result.code} without an item summary`,
          },
      );
      outcomes.push(...waveOutcomes);
      for (const outcome of waveOutcomes) {
        if (!requiresDerivedApproval(outcome)) continue;
        const source = wave.find((item) => item.id === outcome.id);
        if (source) {
          const existing = items.find(
            (item) =>
              item.type === "issue" &&
              !["done", "decided", "rejected", "deferred"].includes(item.status) &&
              item.derivedFrom?.includes(source.id) &&
              isDerivedApprovalTitle(item.title, source.id),
          );
          approvalIssues.set(
            source.id,
            existing?.id ??
              (await addDerivedApprovalIssue(
                projectId,
                source,
                outcome.reason ?? "approval required",
                locale,
              )),
          );
        }
      }
      consecutiveFailures = consecutiveFailureCount(consecutiveFailures, waveOutcomes);
      if (consecutiveFailures >= maxFailures) {
        stopReason = orchestratorTranslator(locale)("night.failureLimit", { count: maxFailures });
        break;
      }
    }
    const processed = new Set(outcomes.map((outcome) => outcome.id));
    for (const item of selected) {
      if (!processed.has(item.id)) {
        outcomes.push({
          id: item.id,
          outcome: "skipped",
          transition: "none",
          reason: stopReason ?? "not started",
        });
      }
    }
    const completedAt = new Date().toISOString();
    const reportsPath = join(resolved.executionPath, "reports", "night-orchestrator");
    mkdirSync(reportsPath, { recursive: true });
    const reportName = `night-orchestrator-${reportStamp(startedAt)}.md`;
    const reportPath = join(reportsPath, reportName);
    writeFileSync(
      reportPath,
      renderNightReport(
        {
          projectId,
          startedAt,
          completedAt,
          selected: [...dependencyItems, ...selected],
          outcomes,
          approvalIssues,
          ...(stopReason ? { stopReason } : {}),
        },
        locale,
      ),
      "utf8",
    );
    process.stdout.write(`[night] morning report: ${relative(specdojoRootDir(), reportPath)}\n`);
    if (outcomes.some((outcome) => outcome.outcome === "failure")) process.exitCode = 2;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

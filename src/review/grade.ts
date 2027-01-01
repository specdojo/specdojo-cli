import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gitEnvironment } from "../shared/git-environment.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { fileURLToPath } from "node:url";
import { sharedTranslator, type SharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { reviewTranslator } from "./messages/index.js";
import type { GradeResult } from "../shared/grade-result.js";
import {
  gradeContentMatches,
  gradeFindingDisplayMessage,
  gradeRecheckCommand,
  gradeResultPathForDocument,
  parseGradeResult,
} from "../shared/grade-result.js";

// review フェーズの前段で runner が行う grade の実行判断と、その結果を review plan へ提示する
// 文面を扱う（PJR-KCMH）。評価は grade が 1 回だけ行い、review は評価結果を事実として受け取る
// （PJR-2ZVS）。鮮度は評価対象の content_hash と、評価の根拠（依存先・型など）の source_hashes を、
// 評価結果サイドカーの記録と比べて判定する（PJR-S7X7）。

export type ReviewGradeTarget = "kata" | "deliverable";

export type ReviewGradeFreshness =
  | { state: "fresh"; sidecarPath: string; result: GradeResult }
  | {
      state: "stale";
      sidecarPath: string;
      result: GradeResult;
      /** Sources changed since the grade. Omitted when the content of the subject changed. */
      changedSources?: string[];
      /** Why the sources could not be compared. */
      sourceError?: string;
    }
  | { state: "missing"; sidecarPath: string }
  | { state: "unresolved"; reason: string }
  | { state: "unreadable"; sidecarPath?: string; reason: string };

export type ReviewGradeOutcome =
  | { action: "skipped" }
  | { action: "executed"; runId: string }
  | { action: "failed"; runId: string; detail: string; attempts: number }
  | { action: "not-run"; detail: string };

export type ReviewGradeAction = { run: true } | { run: false; outcome: ReviewGradeOutcome };

/**
 * Lists the sources (dependencies, kata, viewpoints) changed since the stored grade. src/review
 * must not import src/grade, so the caller passes `changedGradeSources`.
 */
export type ReviewGradeSourceCheck = (opts: {
  subjectPath: string;
  projectId: string;
  rootDir: string;
  result: GradeResult;
}) => string[];

export type ReviewGradeInvoke = (
  command: string,
  args: readonly string[],
  cwd: string,
) => Promise<{ exitCode: number; stderr: string }>;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Classify a stored grade against the current content of its subject. The sources that the grade
 * was based on are compared by `reviewGradeFreshness`.
 */
export function classifyReviewGrade(opts: {
  content: string;
  sidecarPath: string;
  sidecarContent: string | undefined;
}): ReviewGradeFreshness {
  const { content, sidecarPath, sidecarContent } = opts;
  if (sidecarContent === undefined) return { state: "missing", sidecarPath };
  let result: GradeResult;
  try {
    result = parseGradeResult(sidecarContent, sidecarPath);
  } catch (error) {
    return { state: "unreadable", sidecarPath, reason: errorMessage(error) };
  }
  return gradeContentMatches(content, result.content_hash)
    ? { state: "fresh", sidecarPath, result }
    : { state: "stale", sidecarPath, result };
}

/**
 * Read the subject and its sidecar from disk and classify the stored grade. Callers that use the
 * freshness pass `checkSources`; those that only need the sidecar path leave it out.
 */
export function reviewGradeFreshness(opts: {
  subjectPath: string;
  projectId: string;
  rootDir: string;
  locale?: OutputLocale;
  checkSources?: ReviewGradeSourceCheck;
}): ReviewGradeFreshness {
  const { subjectPath, projectId, rootDir } = opts;
  const t = reviewTranslator(opts.locale);
  if (!subjectPath) return { state: "unresolved", reason: t("grade.unresolvedPath") };
  // 宣言したリポジトリの評価対象（`<repo>:<path>`）はそのリポジトリの中で読み、評価結果は
  // プロジェクト側の保存先から引く（PJR-WAXV）。
  let absolute: string;
  try {
    absolute = isRepoQualifiedPath(subjectPath)
      ? resolveCatalogFilePath(repoResolverContextForProject(rootDir, projectId), subjectPath)
      : join(rootDir, subjectPath);
  } catch (error) {
    return { state: "unresolved", reason: errorMessage(error) };
  }
  if (!existsSync(absolute)) {
    return { state: "unresolved", reason: t("grade.missingSubject", { path: subjectPath }) };
  }
  let sidecarPath: string;
  let content: string;
  try {
    content = readFileSync(absolute, "utf8");
    sidecarPath = gradeResultPathForDocument({
      documentPath: absolute,
      project: projectId,
      rootDir,
    });
  } catch (error) {
    return { state: "unresolved", reason: errorMessage(error) };
  }
  let sidecarContent: string | undefined;
  try {
    sidecarContent = existsSync(sidecarPath) ? readFileSync(sidecarPath, "utf8") : undefined;
  } catch (error) {
    return { state: "unreadable", sidecarPath, reason: errorMessage(error) };
  }
  const freshness = classifyReviewGrade({ content, sidecarPath, sidecarContent });
  if (freshness.state !== "fresh" || !opts.checkSources) return freshness;
  const { result } = freshness;
  try {
    const changedSources = opts.checkSources({ subjectPath, projectId, rootDir, result });
    return changedSources.length === 0
      ? freshness
      : { state: "stale", sidecarPath, result, changedSources };
  } catch (error) {
    // A grade whose sources cannot be compared is not shown to be current.
    return { state: "stale", sidecarPath, result, sourceError: errorMessage(error) };
  }
}

/**
 * Decide whether the runner grades the subject before the review plan is written. A fresh grade is
 * reused; an unresolved subject cannot be graded.
 */
export function decideReviewGradeAction(opts: {
  freshness: ReviewGradeFreshness;
  dryRun: boolean;
  locale?: OutputLocale;
}): ReviewGradeAction {
  const { freshness, dryRun } = opts;
  if (freshness.state === "fresh") return { run: false, outcome: { action: "skipped" } };
  if (freshness.state === "unresolved") {
    return { run: false, outcome: { action: "not-run", detail: freshness.reason } };
  }
  if (dryRun) {
    const detail = reviewTranslator(opts.locale)("grade.dryRun");
    return { run: false, outcome: { action: "not-run", detail } };
  }
  return { run: true };
}

export function reviewGradeRunId(taskId: string, now: Date): string {
  const safeTaskId = taskId.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "task";
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  return `review-${safeTaskId}-${stamp}`;
}

export function reviewGradeArgs(opts: {
  runId: string;
  projectId: string;
  target: ReviewGradeTarget;
  subjectPath: string;
  by?: string;
  execDefaultsPath?: string;
}): string[] {
  const args = [
    "grade",
    "run",
    "--isolate-pipeline-state",
    // The review grade writes into the task worktree that the runner commits; never a nested
    // grade worktree, whatever run.grade_execution says (PJR-SG6X).
    "--in-place",
    "--if-busy",
    "wait",
    "--run-id",
    opts.runId,
    "--project",
    opts.projectId,
    "--target",
    opts.target,
  ];
  // kata の対象範囲は --kind で決まる。評価対象の種類を問わず受け付けるよう all を渡す。
  if (opts.target === "kata") args.push("--kind", "all");
  args.push("--path", opts.subjectPath);
  if (opts.by) args.push("--by", opts.by);
  if (opts.execDefaultsPath) args.push("--exec-defaults", opts.execDefaultsPath);
  return args;
}

const defaultInvoke: ReviewGradeInvoke = (command, args, cwd) =>
  new Promise((resolvePromise) => {
    const child = spawn(command, [...args], {
      cwd,
      env: gitEnvironment(),
      stdio: ["ignore", "inherit", "pipe"],
    });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      process.stderr.write(text);
    });
    child.on("error", (error) => resolvePromise({ exitCode: 1, stderr: errorMessage(error) }));
    child.on("close", (code) => resolvePromise({ exitCode: code ?? 1, stderr }));
  });

function lastLine(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.at(-1) ?? "";
}

// grade の出力の形式の誤りなど一過性の失敗に備え、review の前の grade は合計この回数まで試す
// （PJR-M18B）。各試行は別の run id を使い、失敗した試行の状態を引き継がない。
export const REVIEW_GRADE_MAX_ATTEMPTS = 3;

export function reviewGradeAttemptRunId(runId: string, attempt: number): string {
  return attempt <= 1 ? runId : `${runId}-a${attempt}`;
}

/**
 * Runner-side grade before a review plan is generated. The executor never grades (PJR-2ZVS 3.6).
 * A failed grade is retried up to maxAttempts times. Failures are reported in the outcome instead
 * of thrown; the runner then blocks the review task instead of completing it (PJR-M18B).
 */
export async function ensureReviewGrade(opts: {
  taskId: string;
  projectId: string;
  subjectPath: string;
  target: ReviewGradeTarget;
  repoRoot: string;
  dryRun: boolean;
  now?: Date;
  invoke?: ReviewGradeInvoke;
  by?: string;
  execDefaultsPath?: string;
  maxAttempts?: number;
  /** Language of the reasons shown on the screen when the grade does not run. */
  locale?: OutputLocale;
  checkSources?: ReviewGradeSourceCheck;
}): Promise<ReviewGradeOutcome> {
  const freshness = reviewGradeFreshness({
    subjectPath: opts.subjectPath,
    projectId: opts.projectId,
    rootDir: opts.repoRoot,
    locale: opts.locale,
    checkSources: opts.checkSources,
  });
  const decision = decideReviewGradeAction({
    freshness:
      freshness.state === "fresh" && freshness.result.target !== opts.target
        ? { ...freshness, state: "stale" }
        : freshness,
    dryRun: opts.dryRun,
    locale: opts.locale,
  });
  if (!decision.run) return decision.outcome;

  const subjectKey = createHash("sha256").update(opts.subjectPath).digest("hex").slice(0, 10);
  const baseRunId = reviewGradeRunId(`${opts.taskId}-${subjectKey}`, opts.now ?? new Date());
  const invoke = opts.invoke ?? defaultInvoke;
  const maxAttempts = Math.max(1, Math.floor(opts.maxAttempts ?? REVIEW_GRADE_MAX_ATTEMPTS));
  for (let attempt = 1; ; attempt += 1) {
    const runId = reviewGradeAttemptRunId(baseRunId, attempt);
    const detail = await invokeReviewGrade(opts, runId, invoke);
    if (detail === undefined) return { action: "executed", runId };
    if (attempt >= maxAttempts) return { action: "failed", runId, detail, attempts: attempt };
    process.stderr.write(`[grade] attempt ${attempt}/${maxAttempts} failed; retrying: ${detail}\n`);
  }
}

/** Run one grade attempt. Returns undefined on success, or the failure detail. */
async function invokeReviewGrade(
  opts: {
    projectId: string;
    subjectPath: string;
    target: ReviewGradeTarget;
    repoRoot: string;
    by?: string;
    execDefaultsPath?: string;
  },
  runId: string,
  invoke: ReviewGradeInvoke,
): Promise<string | undefined> {
  const args = reviewGradeArgs({
    runId,
    projectId: opts.projectId,
    target: opts.target,
    subjectPath: opts.subjectPath,
    by: opts.by,
    execDefaultsPath: opts.execDefaultsPath,
  });
  try {
    // Resolve the entrypoint from this package, never from the consumer repository.
    const javascript = fileURLToPath(new URL("../specdojo.js", import.meta.url));
    const entryArgs = existsSync(javascript)
      ? [javascript]
      : ["--import", "tsx", fileURLToPath(new URL("../specdojo.ts", import.meta.url))];
    const { exitCode, stderr } = await invoke(
      process.execPath,
      [...entryArgs, ...args],
      opts.repoRoot,
    );
    if (exitCode === 0) return undefined;
    const reason = lastLine(stderr);
    return `${opts.subjectPath}: exit ${exitCode}${reason ? `: ${reason}` : ""}`;
  } catch (error) {
    return `${opts.subjectPath}: ${errorMessage(error)}`;
  }
}

function outcomeText(outcome: ReviewGradeOutcome, t: SharedTranslator): string {
  switch (outcome.action) {
    case "skipped":
      return t("plan.grade.run.skipped");
    case "executed":
      return t("plan.grade.run.executed", { runId: outcome.runId });
    case "failed":
      return t("plan.grade.run.failed", {
        count: outcome.attempts,
        runId: outcome.runId,
        detail: outcome.detail,
      });
    case "not-run":
      return t("plan.grade.run.notRun", { detail: outcome.detail });
  }
}

function freshnessText(freshness: ReviewGradeFreshness, t: SharedTranslator): string {
  switch (freshness.state) {
    case "fresh":
      return t("plan.grade.fresh");
    case "stale":
      if (freshness.sourceError !== undefined) {
        return t("plan.grade.sourcesUnchecked", { reason: freshness.sourceError });
      }
      return freshness.changedSources
        ? t("plan.grade.sourcesChanged", {
            sources: freshness.changedSources.map((source) => `\`${source}\``).join(", "),
          })
        : t("plan.grade.stale");
    case "missing":
      return t("plan.grade.missing");
    case "unresolved":
      return t("plan.grade.unresolved", { reason: freshness.reason });
    case "unreadable":
      return t("plan.grade.unreadable", { reason: freshness.reason });
  }
}

function inlineText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function gradeResultLines(result: GradeResult, t: SharedTranslator): string[] {
  const counts = result.finding_counts;
  const lines = [
    `- \`verdict\`: \`${result.verdict}\``,
    `- \`score\`: ${result.score}`,
    `- ${t("plan.grade.gradedAt", { at: result.graded_at, by: result.graded_by })}`,
    `- ${t("plan.grade.findingCounts", {
      blocker: counts.blocker ?? 0,
      major: counts.major ?? 0,
      minor: counts.minor ?? 0,
      note: counts.note ?? 0,
    })}`,
    "",
    t("plan.grade.viewpoints"),
    "",
  ];
  const viewpoints = Object.entries(result.viewpoints).sort(([a], [b]) => a.localeCompare(b));
  if (viewpoints.length === 0) {
    lines.push(`- ${t("plan.none")}`);
  } else {
    lines.push(`| ${t("plan.grade.viewpointColumn")} | level | score |`, "| --- | --- | --- |");
    for (const [id, value] of viewpoints) {
      lines.push(`| \`${id}\` | ${value.level} | ${value.score} |`);
    }
  }
  lines.push("", "finding:", "");
  if (result.findings.length === 0) {
    lines.push(`- ${t("plan.none")}`);
  } else {
    for (const finding of result.findings) {
      lines.push(
        `- \`${finding.id}\` [${finding.severity}/\`${finding.rule}\`; line=${finding.line}]: ${inlineText(gradeFindingDisplayMessage(finding))}`,
      );
    }
  }
  if (result.pending_decisions?.length) {
    lines.push(
      "",
      t("plan.grade.pending"),
      "",
      ...result.pending_decisions.map((entry) => `- \`${entry.marker}\` [line=${entry.line}]`),
    );
  }
  if (result.recheck?.length) {
    lines.push(
      "",
      t("plan.grade.recheck"),
      "",
      ...result.recheck.map((entry) => {
        const lost = entry.findings.map((finding) => `${finding.severity}/${finding.reason}`);
        return `- ${t("plan.grade.recheckItem", { viewpoint: entry.viewpoint, level: entry.level, findings: lost.join(", ") })}`;
      }),
      `- ${t("plan.grade.recheckCommand", { command: gradeRecheckCommand(result) })}`,
    );
  }
  return lines;
}

/**
 * Render the grade result presented in a review plan. The wording states facts that grade has
 * already settled; it does not ask the reviewer to re-evaluate viewpoints or to raise findings
 * again. Every viewpoint in the result is listed regardless of its evaluation class.
 */
export function renderReviewGradeSummary(
  freshness: ReviewGradeFreshness,
  outcome?: ReviewGradeOutcome,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const t = sharedTranslator(locale);
  const lines = [t("plan.grade.lead"), ""];
  if (outcome) lines.push(`- ${outcomeText(outcome, t)}`);
  lines.push(`- ${freshnessText(freshness, t)}`);
  if (freshness.state === "fresh" || freshness.state === "stale") {
    lines.push(...gradeResultLines(freshness.result, t));
  }
  return lines.join("\n");
}

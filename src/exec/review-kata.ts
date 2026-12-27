import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import type { DeliverableInfo } from "../catalog/document-target.js";
import { specdojoReferencePath } from "../docs/template-resolution.js";
import { changedGradeSources } from "../grade/changed-sources.js";
import { declaredKata, loadRulebookRefs, resolveKataRefs } from "../kata/kata.js";
import { reviewGradeFreshness, renderReviewGradeSummary } from "../review/grade.js";
import type { ReviewVerdict } from "../review/types.js";
import { sharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { getProjectSchedulePath, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { load } from "../shared/yaml.js";
import { taskBelongsToTrack } from "../shared/schedule-task-id.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import type { ReadyTaskView } from "./types.js";

export type KataReviewSubject = { path: string; label: string };

/**
 * `schedule_file` in ready/cpm snapshots is relative to the project's schedule directory, not to
 * the process cwd (PJR-X05N). Resolve it against the configured schedule path first and keep the
 * cwd-relative and absolute forms for callers that already pass a resolvable path.
 */
function strategyDirectories(scheduleFile: string, projectId: string | undefined): string[] {
  const directories: string[] = [];
  if (!isAbsolute(scheduleFile) && projectId) {
    const rootDir = specdojoRootDir();
    const project = loadConfig(rootDir).config?.projects[projectId];
    if (project)
      directories.push(join(rootDir, getProjectSchedulePath(project), dirname(scheduleFile)));
  }
  directories.push(dirname(scheduleFile));
  return directories;
}

/** Read the intent from the task's own track, even when the review approach is fully-guided. */
export function scheduleKataReviewSubjects(
  task: Pick<ReadyTaskView, "id" | "local_id" | "schedule_file">,
  deliverable: DeliverableInfo | null,
  projectId: string | undefined,
): KataReviewSubject[] {
  if (!task.local_id || !task.schedule_file) return [];
  const track = basename(task.schedule_file).match(/^sch-track-(.+)\.ya?ml$/)?.[1];
  if (!track || !taskBelongsToTrack(task.id, track)) return [];
  const strategyPath = strategyDirectories(task.schedule_file, projectId)
    .flatMap((directory) =>
      ["yaml", "yml"].map((ext) => join(directory, `sch-strategy-${track}.${ext}`)),
    )
    .find(existsSync);
  if (!strategyPath) return [];
  const strategy = load(readFileSync(strategyPath, "utf8")) as {
    approach_rules?: Array<{ local_ids: string[]; intent: string; bootstrap_scope?: string[] }>;
  };
  const rule = strategy.approach_rules?.find((rule) => rule.local_ids.includes(task.local_id!));
  if (!rule || !["improve-kata", "bootstrap-kata-set"].includes(rule.intent)) return [];
  const rulebook = deliverable?.deliverable.rulebook;
  // improve-kata・bootstrap-kata-set の段は型そのものを評価するため、kind: generated の
  // 成果物でも宣言された rulebook を解決する（PJR-DM9B）。generated の扱いだけを外す。
  const kind = deliverable?.deliverable.kind;
  const roots = { projectId };
  const refs = resolveKataRefs(rulebook, kind === "generated" ? undefined : kind, roots);
  const subjects: KataReviewSubject[] = [{ path: refs.rulebook, label: "rulebook" }];
  const declarations = rulebook ? loadRulebookRefs(rulebook, roots) : {};
  const declared = rulebook ? declaredKata(rulebook, roots) : [];
  for (const kind of ["recipe", "sample", "template"] as const) {
    const matches = declared.filter((item) => item.kind === kind);
    if (matches.length) {
      subjects.push(
        ...matches.map((item) => ({
          path: specdojoReferencePath(item.fsPath, roots),
          label: `${kind}: ${item.id}`,
        })),
      );
    } else if (
      (kind === "sample" && declarations.sample !== "not-needed") ||
      rule.bootstrap_scope?.includes(kind)
    ) {
      // An absent/undecided required reference must hold the review, not disappear from it.
      subjects.push({ path: "_MISSING_", label: kind });
    }
  }
  return subjects.filter(
    (subject, index) =>
      subjects.findIndex(
        (other) => other.path === subject.path && other.label === subject.label,
      ) === index,
  );
}

export function kataReviewVerdict(
  subjects: readonly KataReviewSubject[],
  projectId: string,
  rootDir: string,
): ReviewVerdict | undefined {
  const grades = subjects.map((subject) =>
    reviewGradeFreshness({
      subjectPath: subject.path === "_MISSING_" ? "" : subject.path,
      projectId,
      rootDir,
      checkSources: changedGradeSources,
    }),
  );
  if (grades.some((grade) => grade.state === "unreadable")) return "grade-unavailable";
  if (grades.some((grade) => grade.state !== "fresh")) return "grade-stale";
  if (
    grades.some(
      (grade) =>
        grade.state === "fresh" &&
        (grade.result.target !== "kata" || grade.result.verdict !== "pass"),
    )
  )
    return "incomplete";
  return undefined;
}

export function kataReviewSummary(
  subjects: readonly KataReviewSubject[],
  projectId: string,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  if (!subjects.length) return "";
  const t = sharedTranslator(locale);
  return [
    t("plan.kataReview.conditions"),
    ...subjects.flatMap((subject) => {
      const freshness = reviewGradeFreshness({
        subjectPath: subject.path === "_MISSING_" ? "" : subject.path,
        projectId,
        rootDir: specdojoRootDir(),
        locale,
        checkSources: changedGradeSources,
      });
      return [
        "",
        t("plan.kataReview.subject", { label: subject.label, path: subject.path }),
        "sidecarPath" in freshness && freshness.sidecarPath
          ? t("plan.kataReview.sidecar", {
              path: relative(specdojoRootDir(), freshness.sidecarPath).replaceAll("\\", "/"),
            })
          : t("plan.kataReview.noSidecar"),
        "",
        renderReviewGradeSummary(freshness, undefined, locale),
      ];
    }),
  ].join("\n");
}

/** Guard the recorded verdict as well as the reviewer prompt, including legacy non-pipeline runs. */
export function enforceKataReviewVerdict(
  resultPath: string,
  subjects: readonly KataReviewSubject[],
  projectId: string,
  rootDir: string,
): void {
  if (!subjects.length || !existsSync(resultPath)) return;
  const verdict = kataReviewVerdict(subjects, projectId, rootDir);
  if (!verdict) return;
  const content = readFileSync(resultPath, "utf8");
  const updated = content.replace(
    /^- verdict:\s*(complete|complete-with-findings)\s*$/m,
    `- verdict: ${verdict}`,
  );
  if (updated !== content)
    writeFileSync(
      resultPath,
      `${updated.trimEnd()}\n\n${execTranslator(execOutputLocale(rootDir))("result.kataVerdictLimited", { verdict })}\n`,
    );
}

import { basename } from "node:path";
import { resolveItemCommitTypeAndScope } from "../register/item.js";
import type { PjrItem } from "../register/register.js";
import { expandCommitMessageTemplate } from "../shared/commit-message-template.js";
import type { SpecDojoProjectConfig, SpecDojoRepoConfig } from "../shared/specdojo-config.js";
import { gitResult } from "../shared/git.js";
import { COMMIT_SUBJECT_MAX_LENGTH, commitSubject } from "./run/mode-shared.js";
import {
  checkReportedCommitSubject,
  historyUsesTerm,
  itemCommitSubjects,
  usesReportedCommitSubject,
} from "./product-commit-subject.js";
import { refsTrailer } from "./repo-trace.js";
import { productIntegrationTarget } from "./task-repos.js";
import type { ProductWorktree } from "./worktree.js";

/**
 * Product messages without `repos[]` templates (PJR-7VTQ): a Conventional Commits subject and
 * Git's own merge subject. `exec(register {id}): {title}` restores the earlier shape of both.
 */
export const DEFAULT_COMMIT_SUBJECT_TEMPLATE = "{type}({scope}): {title}";
export const DEFAULT_MERGE_MESSAGE_TEMPLATE = "Merge branch '{branch}' into {target}";

/** commitlint `body-max-line-length` of conventional projects (and of SpecDojo itself). */
export const COMMIT_BODY_MAX_LINE_LENGTH = 100;

function runSuffix(priorCommitCount: number | undefined): string {
  return priorCommitCount !== undefined && priorCommitCount > 0
    ? ` (run ${priorCommitCount + 1})`
    : "";
}

/** Count earlier non-merge product commits that carry this item's `Refs:` trailer. */
export function countPriorItemCommits(repoPath: string, projectId: string, itemId: string): number {
  const result = gitResult(repoPath, [
    "log",
    "HEAD",
    "--no-merges",
    "--format=%H",
    `--grep=^${refsTrailer(projectId, itemId)}$`,
  ]);
  if (result.status !== 0) return 0;
  return String(result.stdout)
    .split("\n")
    .filter((line) => line.trim() !== "").length;
}

const FIXUP_PREFIX = "fixup! ";

/**
 * Subject of the item's first product commit reachable from HEAD (PJR-AHZK): the oldest non-merge
 * commit carrying the item's `Refs:` trailer whose subject is not itself a `fixup!`. Returns null
 * when there is none (for example when the original commit was dropped by a rebase).
 */
export function firstItemCommitSubject(
  repoPath: string,
  projectId: string,
  itemId: string,
): string | null {
  const result = gitResult(repoPath, [
    "log",
    "HEAD",
    "--no-merges",
    "--reverse",
    "--format=%s",
    `--grep=^${refsTrailer(projectId, itemId)}$`,
  ]);
  if (result.status !== 0) return null;
  const subject = String(result.stdout)
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "" && !line.startsWith(FIXUP_PREFIX));
  return subject ?? null;
}

/** How a product commit of a re-integrated item is shaped (`repos[].rerun_commit`). */
export type RerunCommitPlan =
  | { shape: "first" }
  | { shape: "numbered"; priorCommitCount: number; fallbackReason?: string }
  | { shape: "fixup"; priorCommitCount: number; fixupOf: string };

/**
 * Decide the shape of this item's product commit from the configured `rerun_commit` and the
 * earlier commits of the item. `fixup` falls back to the numbered shape, with a reason for the
 * run record, when no first commit of the item can be found.
 */
export function planRerunCommit(params: {
  repoConfig?: Pick<SpecDojoRepoConfig, "rerun_commit">;
  priorCommitCount: number;
  firstSubject: string | null;
}): RerunCommitPlan {
  const { priorCommitCount } = params;
  if (priorCommitCount <= 0) return { shape: "first" };
  if (params.repoConfig?.rerun_commit !== "fixup") return { shape: "numbered", priorCommitCount };
  if (params.firstSubject === null) {
    return {
      shape: "numbered",
      priorCommitCount,
      fallbackReason:
        "rerun_commit is fixup, but no first commit of the item (a non-fixup commit with its " +
        "Refs: trailer) is reachable from HEAD; committed in the numbered shape instead",
    };
  }
  return { shape: "fixup", priorCommitCount, fixupOf: params.firstSubject };
}

/** Read the item's earlier commits in `repoPath` and plan the shape of its next product commit. */
export function resolveRerunCommitPlan(params: {
  repoPath: string;
  projectId: string;
  itemId: string;
  repoConfig?: Pick<SpecDojoRepoConfig, "rerun_commit">;
}): RerunCommitPlan {
  const priorCommitCount = countPriorItemCommits(params.repoPath, params.projectId, params.itemId);
  const firstSubject =
    priorCommitCount > 0 && params.repoConfig?.rerun_commit === "fixup"
      ? firstItemCommitSubject(params.repoPath, params.projectId, params.itemId)
      : null;
  return planRerunCommit({ repoConfig: params.repoConfig, priorCommitCount, firstSubject });
}

// A list item keeps its marker on the first line and aligns wrapped lines under its text.
const LIST_MARKER = /^(\s*(?:[-*+]|\d+[.)])\s+)/u;

/** Split one line into pieces of at most `limit` UTF-16 units, preferring spaces as breaks. */
function wrapLine(line: string, limit: number): string[] {
  if (line.length <= limit) return [line];
  const marker = LIST_MARKER.exec(line)?.[1] ?? "";
  const indent = marker.length > 0 && marker.length < limit / 2 ? " ".repeat(marker.length) : "";
  const lines: string[] = [];
  let rest = line;
  let prefix = "";
  while (prefix.length + rest.length > limit) {
    const room = limit - prefix.length;
    // Never split a surrogate pair; count in UTF-16 units as commitlint does.
    let cut = 0;
    for (const char of rest) {
      if (cut + char.length > room) break;
      cut += char.length;
    }
    const space = rest.lastIndexOf(" ", cut);
    const minimum = prefix === "" ? marker.length : 0;
    const at = space > minimum ? space : cut;
    lines.push(`${prefix}${rest.slice(0, at)}`.trimEnd());
    rest = rest.slice(at).trimStart();
    prefix = indent;
    if (rest === "") break;
  }
  if (rest !== "") lines.push(`${prefix}${rest}`);
  return lines;
}

/**
 * Normalize an executor-written product commit body (PJR-3KWM): drop `Refs:` lines (the runner
 * owns the single trailer), trim trailing spaces, collapse blank runs, and wrap long lines so the
 * commit passes commitlint's `body-max-line-length`. Returns "" when nothing remains.
 */
export function formatProductCommitBody(body: string): string {
  const lines = body
    .replace(/\r\n?/gu, "\n")
    .replace(/\t/gu, "  ")
    // Control characters other than the newline.
    .replace(/[^\n\P{Cc}]/gu, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => !/^\s*Refs:/iu.test(line));
  const paragraphs: string[] = [];
  for (const line of lines) {
    if (line === "" && (paragraphs.length === 0 || paragraphs.at(-1) === "")) continue;
    paragraphs.push(...(line === "" ? [""] : wrapLine(line, COMMIT_BODY_MAX_LINE_LENGTH)));
  }
  while (paragraphs.at(-1) === "") paragraphs.pop();
  return paragraphs.join("\n");
}

type ProductMessageParams = {
  projectId: string;
  item: Pick<PjrItem, "id" | "title" | "type" | "commitType" | "commitScope">;
  ticketPath?: string | null;
  projectConfig?: SpecDojoProjectConfig;
  repoConfig?: SpecDojoRepoConfig;
  product: ProductWorktree;
  kind: "commit" | "merge";
  /** Value of `{title}` in a commit subject (PJR-5VSS). Defaults to the item title. */
  title?: string;
  /** Earlier product commits of this item; a commit subject gets a run number when above 0. */
  priorCommitCount?: number;
  /**
   * Subject of the item's first product commit (PJR-AHZK). When set for `kind: "commit"`, the
   * subject becomes `fixup! <fixupOf>` in full (git's autosquash matches it against that commit)
   * and the run number is not added. The body and the `Refs:` trailer stay as for other commits.
   */
  fixupOf?: string;
  /**
   * Executor-reported body of this repository's commit (PJR-3KWM). Used only for `kind: "commit"`
   * unless `repoConfig.commit_body` is false; then the message is the subject and the trailer.
   */
  body?: string;
};

function expandProductTemplate(params: ProductMessageParams): string {
  const { item, projectId, repoConfig, product } = params;
  const template =
    params.kind === "commit"
      ? (repoConfig?.commit_subject_template ?? DEFAULT_COMMIT_SUBJECT_TEMPLATE)
      : (repoConfig?.merge_message_template ?? DEFAULT_MERGE_MESSAGE_TEMPLATE);
  const { type, scope } = resolveItemCommitTypeAndScope(item, {
    projectConfig: params.projectConfig,
    repoConfig,
  });
  const topic = params.ticketPath
    ? basename(params.ticketPath)
        .replace(/^pjr-[a-z0-9]{4}-/, "")
        .replace(/\.md$/, "")
    : item.id.toLowerCase();
  const itemTitle = item.title.replace(/\s+/g, " ").trim() || item.id;
  return expandCommitMessageTemplate(template, {
    id: item.id,
    project: projectId,
    topic,
    type,
    scope: scope ?? "",
    // An item without a title still gets a subject that names it.
    title: params.kind === "commit" ? (params.title ?? itemTitle) : itemTitle,
    branch: product.branch,
    target: productIntegrationTarget(product),
  });
}

/** Build only product messages; project bookkeeping keeps its existing subjects. */
export function registerProductMessage(params: ProductMessageParams): string {
  const { item, projectId, repoConfig, product } = params;
  const expanded = expandProductTemplate(params);
  // Commit templates are subjects; merge templates may also provide a body.
  const [first = "", ...body] = expanded.replace(/\r\n?/g, "\n").trim().split("\n");
  const commitBody =
    params.kind === "commit" && repoConfig?.commit_body !== false && params.body
      ? formatProductCommitBody(params.body)
      : "";
  const message =
    params.kind === "commit"
      ? [
          params.fixupOf
            ? `${FIXUP_PREFIX}${params.fixupOf.replace(/\s+/g, " ").trim()}`
            : commitSubject("", expanded, runSuffix(params.priorCommitCount)),
          ...(commitBody ? ["", commitBody] : []),
        ].join("\n")
      : [commitSubject("", first), ...body].join("\n");
  const trailer = refsTrailer(projectId, item.id);
  // Keep exactly one required trailer at the end, even if the template supplied it earlier.
  const withoutTrailer = message
    .split("\n")
    .filter((line) => line.trim() !== trailer)
    .join("\n")
    .trimEnd();
  if (!withoutTrailer.split("\n")[0]?.trim()) {
    throw new Error(
      `${product.name}: ${params.kind} message template expanded to an empty subject`,
    );
  }
  return `${withoutTrailer}\n\n${trailer}`;
}

/**
 * Message of the next product commit of an item (PJR-5VSS), read against the history the commit
 * joins. The `{title}` is the executor-reported subject; `(run N)` is added only when an earlier
 * commit of the item already has that subject. Without a usable report, the item title is used
 * and every rerun is numbered, as with `commit_subject_source: "item"`. `notes` explains each
 * fallback for the run record; none of them stops the run.
 */
export function registerProductCommitMessage(
  params: Omit<ProductMessageParams, "kind" | "title" | "priorCommitCount" | "fixupOf"> & {
    /** Subject the executor reported for this repository. */
    reportedSubject?: string;
  },
): { message: string; notes: string[] } {
  const { reportedSubject, ...rest } = params;
  const base = { ...rest, kind: "commit" as const };
  const { projectId, item, repoConfig } = params;
  const repoPath = params.product.path;
  const notes: string[] = [];
  const rerun = resolveRerunCommitPlan({ repoPath, projectId, itemId: item.id, repoConfig });
  if (rerun.shape === "fixup") {
    return { message: registerProductMessage({ ...base, fixupOf: rerun.fixupOf }), notes };
  }
  if (rerun.shape === "numbered" && rerun.fallbackReason) {
    notes.push(`rerun_commit fallback: ${rerun.fallbackReason}`);
  }
  const priorCommitCount = rerun.shape === "first" ? 0 : rerun.priorCommitCount;
  const itemTitleMessage = (): string => registerProductMessage({ ...base, priorCommitCount });
  if (!usesReportedCommitSubject(repoConfig)) return { message: itemTitleMessage(), notes };

  const fallBack = (reason: string): { message: string; notes: string[] } => ({
    message: itemTitleMessage(),
    notes: [...notes, `commit subject fallback: ${reason}; used the item title instead`],
  });
  const checked = checkReportedCommitSubject(reportedSubject, item.title, (term) =>
    historyUsesTerm(repoPath, term),
  );
  if ("reason" in checked) return fallBack(checked.reason);
  const titled = { ...base, title: checked.title };
  const subject = expandProductTemplate(titled).replace(/\s+/g, " ").trim();
  if (subject.length > COMMIT_SUBJECT_MAX_LENGTH) {
    return fallBack(
      `the subject would be ${subject.length} characters (at most ${COMMIT_SUBJECT_MAX_LENGTH})`,
    );
  }
  const earlier = new Set(itemCommitSubjects(repoPath, projectId, item.id));
  const unnumbered = new Set([...earlier].map((line) => line.replace(/ \(run \d+\)$/u, "")));
  if (!unnumbered.has(subject)) return { message: registerProductMessage(titled), notes };
  // A squash can lower the count below a number already in the history, so skip the used ones.
  for (let count = Math.max(priorCommitCount, 1); ; count++) {
    const message = registerProductMessage({ ...titled, priorCommitCount: count });
    if (!earlier.has(message.split("\n")[0] ?? "")) return { message, notes };
  }
}

import { basename } from "node:path";
import { resolveItemCommitTypeAndScope } from "../register/item.js";
import type { PjrItem } from "../register/register.js";
import { expandCommitMessageTemplate } from "../shared/commit-message-template.js";
import type { SpecDojoProjectConfig, SpecDojoRepoConfig } from "../shared/specdojo-config.js";
import { gitResult } from "../shared/git.js";
import { commitSubject } from "./run/mode-shared.js";
import { refsTrailer } from "./repo-trace.js";
import { productIntegrationTarget } from "./task-repos.js";
import type { ProductWorktree } from "./worktree.js";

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

/** Build only product messages; project bookkeeping keeps its existing subjects. */
export function registerProductMessage(params: {
  projectId: string;
  item: Pick<PjrItem, "id" | "title" | "type" | "commitType" | "commitScope">;
  ticketPath?: string | null;
  projectConfig?: SpecDojoProjectConfig;
  repoConfig?: SpecDojoRepoConfig;
  product: ProductWorktree;
  kind: "commit" | "merge";
  /** Earlier product commits of this item; a commit subject gets a run number when above 0. */
  priorCommitCount?: number;
  /**
   * Executor-reported body of this repository's commit (PJR-3KWM). Used only for `kind: "commit"`
   * when `repoConfig.commit_body` is true; otherwise the message keeps the legacy shape.
   */
  body?: string;
}): string {
  const { item, projectId, repoConfig, product } = params;
  const template =
    params.kind === "commit"
      ? repoConfig?.commit_subject_template
      : repoConfig?.merge_message_template;
  const { type, scope } = resolveItemCommitTypeAndScope(item, {
    projectConfig: params.projectConfig,
    repoConfig,
  });
  const topic = params.ticketPath
    ? basename(params.ticketPath)
        .replace(/^pjr-[a-z0-9]{4}-/, "")
        .replace(/\.md$/, "")
    : item.id.toLowerCase();
  const expanded =
    template === undefined
      ? commitSubject(`exec(register ${item.id}): `, item.title)
      : expandCommitMessageTemplate(template, {
          id: item.id,
          project: projectId,
          topic,
          type,
          scope: scope ?? "",
          title: item.title.replace(/\s+/g, " ").trim(),
          branch: product.branch,
          target: productIntegrationTarget(product),
        });
  // Commit templates are subjects; merge templates may also provide a body.
  const [first = "", ...body] = expanded.replace(/\r\n?/g, "\n").trim().split("\n");
  const commitBody =
    params.kind === "commit" && repoConfig?.commit_body === true && params.body
      ? formatProductCommitBody(params.body)
      : "";
  const message =
    params.kind === "commit"
      ? [
          commitSubject("", expanded, runSuffix(params.priorCommitCount)),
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

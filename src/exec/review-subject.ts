// review の対象の内容を、review の開始時と完了の記録の前に runner が比べる（PJR-XFPZ）。
// 比べるのは対象のパスだけなので、review が書く result と実行の記録では変化とみなさない。
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gitOutput } from "../shared/git.js";
import { gradeContentHash } from "../shared/grade-result.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { execOutputLocale } from "./messages/index.js";
import { overriddenReviewResultContent } from "./review-result-decision.js";

/**
 * Content hashes of one review subject when the review started. `integration` is the copy in the
 * checkout that receives the work (the only one for an in-place run) and `worktree` the copy that
 * the review agent reads in the task worktree. Null means that the subject could not be read.
 */
export type ReviewSubjectHash = {
  /** Catalog path: project-relative, or `<repo>:<path>` for a declared repository. */
  path: string;
  integration: string | null;
  worktree?: string | null;
};

export type ReviewSubjectCheckout = "integration" | "worktree";

export type ReviewSubjectChange = { path: string; checkout: ReviewSubjectCheckout };

export type ReviewSubjectHashContext = {
  projectId: string | undefined;
  /** Execution records of the checkout; a subject directory that contains them ignores them. */
  executionPath: string;
};

function fileHash(path: string): string {
  const content = readFileSync(path);
  // Text uses the same rule as the `content_hash` of a grade, so line endings do not count.
  return content.includes(0)
    ? createHash("sha256").update(content).digest("hex")
    : gradeContentHash(content.toString("utf8"));
}

// Directory subjects follow Git: ignored build outputs are not part of the content.
function directoryHash(directory: string, executionPath: string): string {
  const executionPrefix = `${relative(directory, executionPath).split(sep).join("/")}/`;
  const files = gitOutput(directory, ["ls-files", "-z", "-co", "--exclude-standard", "--", "."])
    .split("\0")
    .filter((path) => path && !path.startsWith(executionPrefix));
  const hash = createHash("sha256");
  for (const path of [...new Set(files)].sort()) {
    const file = join(directory, path);
    if (existsSync(file) && statSync(file).isFile()) hash.update(`${path}\0${fileHash(file)}\n`);
  }
  return hash.digest("hex");
}

/** Hash one subject in the checkout rooted at `rootDir`; null when it is missing or unreadable. */
export function reviewSubjectHash(
  subjectPath: string,
  rootDir: string,
  context: ReviewSubjectHashContext,
): string | null {
  try {
    const path = resolveCatalogFilePath(
      repoResolverContextForProject(rootDir, context.projectId),
      subjectPath,
    );
    return statSync(path).isDirectory()
      ? directoryHash(path, context.executionPath)
      : fileHash(path);
  } catch {
    return null;
  }
}

/** Record the subjects in the integration checkout before the review agent starts. */
export function captureReviewSubjects(
  paths: readonly string[],
  rootDir: string,
  context: ReviewSubjectHashContext,
): ReviewSubjectHash[] {
  return [...new Set(paths)].map((path) => ({
    path,
    integration: reviewSubjectHash(path, rootDir, context),
  }));
}

/**
 * Complete the start-of-review hashes with the task worktree. A resumed review keeps its worktree,
 * so when the integration checkout moved on since the recorded start and the worktree does not hold
 * the new content, the recorded hash is kept and the check before completion still finds the change.
 */
export function withWorktreeReviewSubjects(
  subjects: readonly ReviewSubjectHash[],
  worktreeRoot: string,
  context: ReviewSubjectHashContext,
  recorded: readonly ReviewSubjectHash[] = [],
): ReviewSubjectHash[] {
  return subjects.map((subject) => {
    const worktree = reviewSubjectHash(subject.path, worktreeRoot, context);
    const previous = recorded.find((entry) => entry.path === subject.path);
    const integration =
      previous && worktree !== subject.integration ? previous.integration : subject.integration;
    return { path: subject.path, integration, worktree };
  });
}

/** Subjects whose current content differs from the start of the review, with the checkout. */
export function changedReviewSubjects(
  subjects: readonly ReviewSubjectHash[],
  checkouts: Partial<Record<ReviewSubjectCheckout, { rootDir: string; executionPath: string }>>,
  projectId: string | undefined,
): ReviewSubjectChange[] {
  return subjects.flatMap((subject) =>
    (["integration", "worktree"] as const).flatMap((checkout) => {
      const location = checkouts[checkout];
      const before = subject[checkout];
      if (!location || before === undefined) return [];
      const after = reviewSubjectHash(subject.path, location.rootDir, {
        projectId,
        executionPath: location.executionPath,
      });
      return after === before ? [] : [{ path: subject.path, checkout }];
    }),
  );
}

/** Block reason with the next action. The review result keeps the same text. */
export function changedReviewSubjectReason(
  changes: readonly ReviewSubjectChange[],
  nextAction: string,
): string {
  const details = changes.map(
    ({ path, checkout }) =>
      `${path} (${checkout === "worktree" ? "task worktree" : "integration checkout"})`,
  );
  return (
    "review verdict is changed-during-review: the content of the review subject changed after the " +
    `review started: ${details.join(", ")}; need=${nextAction}`
  );
}

/** Replace the verdict that the review recorded for the previous content. */
export function recordChangedDuringReview(resultPath: string, reason: string): void {
  const content = readFileSync(resultPath, "utf8");
  writeFileSync(
    resultPath,
    overriddenReviewResultContent(content, "changed-during-review", reason, execOutputLocale()),
    "utf8",
  );
}

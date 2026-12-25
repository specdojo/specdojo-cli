// trace touched (PJR-3D3D / BEQ7): warn when a change touches the evidence of a ready document.
// The commit hook passes the staged change and CI passes a base revision. It only warns: the
// document may still be right, and a person decides whether to edit it or run trace confirm.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { relative, sep } from "node:path";
import type { EvidenceRef } from "../shared/catalog-render.js";
import { isYamlDocument, parseYamlMetadata } from "../shared/document-metadata.js";
import { excludedPathsIn } from "../shared/evidence-exclude.js";
import { isSkippedEvidenceFile, sourceEvidenceHash } from "../shared/evidence-hash.js";
import { parseSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { gitEnvironment } from "../shared/git-environment.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  repoResolverContextForProject,
  requireAvailable,
  resolveRepoPathValue,
  type RepoResolverContext,
} from "../shared/repo-resolver.js";
import { getOutputLocale, loadConfig } from "../shared/specdojo-config.js";
import { errorSummary } from "../shared/text.js";
import { traceTranslator, type TraceTranslator } from "./messages/index.js";
import {
  evidenceDocuments,
  selectProjectId,
  skippedCatalogLines,
  type SkippedCatalog,
} from "./stale.js";

/** One changed file: its content before and after the change (`undefined` when absent). */
export type FileChange = { path: string; before?: string; after?: string };

/** Evidence of a ready document, with paths relative to the repository of the change. */
export type ReadyEvidenceDocument = {
  path: string;
  localId: string;
  /** `excluded`: paths of `evidence.exclude` below the evidence, relative to it. */
  refs: Array<{ ref: EvidenceRef; path: string; excluded?: readonly string[] }>;
};

export type TouchedEvidence = { ref: EvidenceRef; files: string[] };

export type TouchedDocument = { path: string; localId: string; evidence: TouchedEvidence[] };

export type TraceTouchedReport = {
  /** Ready documents whose evidence is in the repository of the change. */
  ready: number;
  changedFiles: number;
  touched: TouchedDocument[];
  /** Documents whose status or evidence cannot be read; they may be ready and touched. */
  skipped: SkippedDocument[];
  /** Catalog files that cannot be read; the documents they list were not checked. */
  skippedCatalogs: SkippedCatalog[];
};

export type SkippedDocument = { path: string; localId: string; reason: string };

function refCovers(refPath: string, file: string, excluded?: readonly string[]): boolean {
  if (refPath === "." || refPath === "") return !isSkippedEvidenceFile(file, excluded);
  if (file === refPath) return true;
  return (
    file.startsWith(`${refPath}/`) &&
    !isSkippedEvidenceFile(file.slice(refPath.length + 1), excluded)
  );
}

/** A symbol names declarations in one file; other refs cover a file or a directory. */
function isEvidenceFile(entry: ReadyEvidenceDocument["refs"][number], file: string): boolean {
  return entry.ref.symbol ? file === entry.path : refCovers(entry.path, file, entry.excluded);
}

function changesEvidence(change: FileChange, refPath: string, symbol?: string): boolean {
  const hashOf = (content: string | undefined) =>
    sourceEvidenceHash(content, change.path, refPath === change.path ? symbol : undefined);
  return hashOf(change.before) !== hashOf(change.after);
}

/**
 * Ready documents whose evidence the change alters. A change that only reformats code (same
 * syntax tree) or does not reach the declarations a `symbol` names is not a touch.
 */
export function findTouchedEvidence(
  documents: readonly ReadyEvidenceDocument[],
  changes: readonly FileChange[],
): TouchedDocument[] {
  const touched: TouchedDocument[] = [];
  for (const document of documents) {
    const evidence: TouchedEvidence[] = [];
    for (const entry of document.refs) {
      const { ref, path } = entry;
      const files = changes
        .filter((change) => isEvidenceFile(entry, change.path))
        .filter((change) => changesEvidence(change, path, ref.symbol))
        .map((change) => change.path);
      if (files.length > 0) evidence.push({ ref, files });
    }
    if (evidence.length > 0) {
      touched.push({ path: document.path, localId: document.localId, evidence });
    }
  }
  return touched;
}

function git(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    env: gitEnvironment(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 256 * 1024 * 1024,
  });
}

function showBlob(root: string, spec: string): string | undefined {
  try {
    return git(root, ["show", spec]);
  } catch {
    // Absent in that revision (added or deleted file, or no commit yet).
    return undefined;
  }
}

export type ChangeRange = { staged: true } | { base: string };

/**
 * Changed files of the staged change or of `base...HEAD`. Both versions' content is read only for
 * the files `isNeeded` selects: each read starts git, and the other files can be large.
 */
export function collectGitChanges(
  root: string,
  range: ChangeRange,
  isNeeded: (path: string) => boolean,
): { changedFiles: number; changes: FileChange[] } {
  let names: string;
  let before: (path: string) => string | undefined;
  let after: (path: string) => string | undefined;
  if ("staged" in range) {
    names = git(root, ["diff", "--cached", "--name-only", "--no-renames", "-z"]);
    before = (path) => showBlob(root, `HEAD:${path}`);
    after = (path) => showBlob(root, `:${path}`);
  } else {
    const mergeBase = git(root, ["merge-base", range.base, "HEAD"]).trim();
    names = git(root, ["diff", "--name-only", "--no-renames", "-z", mergeBase, "HEAD"]);
    before = (path) => showBlob(root, `${mergeBase}:${path}`);
    after = (path) => showBlob(root, `HEAD:${path}`);
  }
  const paths = names.split("\0").filter((path) => path.length > 0);
  const changes = paths
    .filter(isNeeded)
    .sort()
    .map((path) => ({ path, before: before(path), after: after(path) }));
  return { changedFiles: paths.length, changes };
}

// The native version also expands Windows short names (`RUNNER~1`), which git reports in full.
function realRoot(path: string): string {
  return existsSync(path) ? realpathSync.native(path) : path;
}

/**
 * Status of a document, or undefined when it is not written yet or has no SpecDojo metadata.
 * Throws when the status cannot be known, so that the document is reported instead of dropped.
 */
function documentStatus(
  context: RepoResolverContext,
  path: string,
  t: TraceTranslator,
): string | undefined {
  const location = resolveRepoPathValue(context, path);
  requireAvailable(location, path);
  if (!existsSync(location.absolutePath) || !statSync(location.absolutePath).isFile()) {
    return undefined;
  }
  const content = readFileSync(location.absolutePath, "utf8");
  const metadata = isYamlDocument(path)
    ? parseYamlMetadata(content)
    : parseSpecdojoNamespace(content);
  if (metadata === undefined) return undefined;
  const status = (metadata as { status?: unknown } | null)?.status;
  if (typeof status !== "string") throw new Error(t("skipped.invalidStatus"));
  return status;
}

export type ReadyEvidence = Pick<TraceTouchedReport, "skipped" | "skippedCatalogs"> & {
  documents: ReadyEvidenceDocument[];
};

/**
 * Ready catalog documents with the evidence refs that live in the repository at `gitRoot`, and
 * what could not be read. Evidence in another declared repository is checked by running the
 * command there.
 */
export function readyEvidenceDocuments(
  rootDir: string,
  projectId: string,
  gitRoot: string,
): ReadyEvidence {
  const context = repoResolverContextForProject(rootDir, projectId);
  const t = traceTranslator(getOutputLocale(loadConfig(rootDir).config));
  const root = realRoot(gitRoot);
  const catalog = evidenceDocuments(rootDir, projectId);
  const documents: ReadyEvidenceDocument[] = [];
  const skipped: SkippedDocument[] = [];
  for (const document of catalog.documents) {
    const entry = { path: document.path, localId: document.localId };
    try {
      if (documentStatus(context, document.path, t) !== "ready") continue;
    } catch (error) {
      skipped.push({ ...entry, reason: errorSummary(error) });
      continue;
    }
    const refs: ReadyEvidenceDocument["refs"] = [];
    const problems: string[] = [];
    for (const ref of document.refs) {
      try {
        const location = resolveRepoPathValue(context, ref.path);
        if (realRoot(location.root) !== root) continue;
        // Git lists normalized paths, while `location.path` keeps `lib/` or `./lib` as written.
        const path = relative(location.root, location.absolutePath).split(sep).join("/") || ".";
        refs.push({ ref, path, excluded: excludedPathsIn(context, location) });
      } catch (error) {
        problems.push(errorSummary(error));
      }
    }
    if (problems.length > 0) skipped.push({ ...entry, reason: problems.join("; ") });
    if (refs.length > 0) documents.push({ ...entry, refs });
  }
  return { documents, skipped, skippedCatalogs: catalog.skippedCatalogs };
}

export function traceTouched(opts: {
  rootDir: string;
  project?: string;
  range: ChangeRange;
}): TraceTouchedReport {
  const projectId = selectProjectId(opts.rootDir, opts.project);
  const gitRoot = git(opts.rootDir, ["rev-parse", "--show-toplevel"]).trim();
  const { documents, skipped, skippedCatalogs } = readyEvidenceDocuments(
    opts.rootDir,
    projectId,
    gitRoot,
  );
  const refs = documents.flatMap((document) => document.refs);
  const { changedFiles, changes } = collectGitChanges(gitRoot, opts.range, (file) =>
    refs.some((ref) => isEvidenceFile(ref, file)),
  );
  return {
    ready: documents.length,
    changedFiles,
    touched: findTouchedEvidence(documents, changes),
    skipped,
    skippedCatalogs,
  };
}

function refLabel(ref: EvidenceRef): string {
  return ref.symbol ? `${ref.path} (symbol ${ref.symbol})` : ref.path;
}

const NEXT_STEP =
  "check the document: edit it and grade it, or record that it needs no change with `specdojo trace confirm <path> --reason <text> --by <name>`";

/** Text report for the commit hook, or GitHub Actions annotations for CI. */
export function formatTraceTouchedReport(
  report: TraceTouchedReport,
  format: "text" | "github" = "text",
  locale?: OutputLocale,
): string {
  const t = traceTranslator(locale);
  const lines = [
    ...skippedCatalogLines(report.skippedCatalogs, locale),
    ...report.skipped.map(({ path, localId, reason }) =>
      t("skipped.document", { path, id: localId, reason }),
    ),
  ];
  const skippedCount = lines.length;
  // One annotation for all of them: GitHub shows only a limited number per step.
  if (format === "github" && skippedCount > 0) {
    const message = t("skipped.annotation", { count: skippedCount });
    lines.push(`::warning title=trace touched skipped items::${message}`);
  }
  for (const document of report.touched) {
    if (format === "github") {
      for (const evidence of document.evidence) {
        for (const file of evidence.files) {
          const message = `${file} changes the evidence ${refLabel(evidence.ref)} of the ready document ${document.path} [${document.localId}]; ${NEXT_STEP}`;
          lines.push(
            `::warning file=${file},title=ready document evidence changed::${message.replace(/%/gu, "%25").replace(/\r?\n/gu, " ")}`,
          );
        }
      }
      continue;
    }
    lines.push(`warning: evidence of ready document ${document.path} [${document.localId}]`);
    for (const evidence of document.evidence) {
      const files = evidence.files.join(", ");
      lines.push(
        files === evidence.ref.path
          ? `  ${refLabel(evidence.ref)}`
          : `  ${refLabel(evidence.ref)}: ${files}`,
      );
    }
  }
  if (format === "text" && report.touched.length > 0) lines.push(`  -> ${NEXT_STEP}`);
  lines.push(
    `trace touched: changed=${report.changedFiles} ready=${report.ready} touched=${report.touched.length} skipped=${skippedCount}`,
  );
  return `${lines.join("\n")}\n`;
}

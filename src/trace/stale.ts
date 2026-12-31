// trace stale / trace confirm (PJR-QTTK): compare the evidence baseline in each grade result with
// the current implementation, and let a person record a baseline with a reason.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { collectResolvedDeliverables, readCatalogDocs } from "../catalog/build.js";
import type { ResolvedDeliverable } from "../catalog/build-references.js";
import { isTrashedPath, resolveBasePath } from "../catalog/paths.js";
import type { EvidenceRef } from "../shared/catalog-render.js";
import {
  buildEvidenceBaseline,
  currentEvidence,
  evidenceKey,
} from "../shared/evidence-baseline.js";
import { gitEnvironment } from "../shared/git-environment.js";
import {
  gradeContentHash,
  gradeResultPathForDocument,
  readGradeResult,
  type EvidenceBaseline,
} from "../shared/grade-result.js";
import {
  requireAvailable,
  repoResolverContextForProject,
  resolveRepoPathValue,
  type RepoResolverContext,
} from "../shared/repo-resolver.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  getOutputLocale,
  getProjectCatalogPath,
  loadConfig,
  selectConfigProjectId,
} from "../shared/specdojo-config.js";
import { errorSummary } from "../shared/text.js";
import { writeGradeResult } from "../grade/result.js";
import { traceTranslator } from "./messages/index.js";

export type EvidenceCommit = { hash: string; date: string; subject: string };

export type StaleEvidence = {
  path: string;
  symbol?: string;
  change: "changed" | "added" | "removed";
  /** Commits after the baseline that touched the file (file level, also for a symbol). */
  commits: EvidenceCommit[];
};

export type StaleDocument = {
  path: string;
  localId: string;
  baseline: Pick<EvidenceBaseline, "recorded_at" | "method" | "run_id" | "by" | "reason">;
  evidence: StaleEvidence[];
};

export type TraceStaleReport = {
  checked: number;
  stale: StaleDocument[];
  /** Documents with evidence_refs but no baseline (never passed grade nor confirmed). */
  noBaseline: Array<{ path: string; localId: string }>;
  /** Catalog documents that are not written yet; they have nothing to compare. */
  notCreated: Array<{ path: string; localId: string }>;
  /** Documents or evidence that cannot be compared: repository not checked out, broken result. */
  unavailable: Array<{ path: string; localId: string; message: string }>;
  /** Catalog files that cannot be read; the documents they list were not checked. */
  skippedCatalogs: SkippedCatalog[];
};

export type SkippedCatalog = { path: string; reason: string };

type EvidenceDocument = {
  /** Catalog path value (`<repo>:<path>` for a document in a declared repository). */
  path: string;
  localId: string;
  refs: EvidenceRef[];
};

export function selectProjectId(rootDir: string, projectOption: string | undefined): string {
  const { config } = loadConfig(rootDir);
  if (!config) throw new Error("trace requires .specdojo/specdojo.config.json");
  const id = selectConfigProjectId(config, projectOption, rootDir);
  if (!config.projects[id]) throw new Error(`Unknown project: ${id}`);
  return id;
}

/** Catalog deliverables that declare evidence_refs, in catalog order, and the unreadable catalogs. */
export function evidenceDocuments(
  rootDir: string,
  projectId: string,
): { documents: EvidenceDocument[]; skippedCatalogs: SkippedCatalog[] } {
  const { config } = loadConfig(rootDir);
  const project = config?.projects[projectId];
  const catalog = project ? getProjectCatalogPath(project) : undefined;
  if (!catalog) throw new Error(`project ${projectId} has no catalog_path`);
  const documents: EvidenceDocument[] = [];
  const seen = new Set<string>();
  const { loaded: catalogs, skipped } = readCatalogDocs(
    resolve(rootDir, catalog),
    getOutputLocale(config),
  );
  for (const loaded of catalogs) {
    const resolved: ResolvedDeliverable[] = [];
    collectResolvedDeliverables(
      loaded.doc.groups,
      resolveBasePath("", loaded.doc.base_path),
      resolved,
    );
    for (const { item, resolvedPath } of resolved) {
      if (item.kind === "generated" || !item.path || !item.evidence_refs?.length) continue;
      if (isTrashedPath(resolvedPath) || seen.has(resolvedPath)) continue;
      seen.add(resolvedPath);
      documents.push({ path: resolvedPath, localId: item.local_id, refs: item.evidence_refs });
    }
  }
  return {
    documents,
    skippedCatalogs: skipped.map(({ filePath, reason }) => ({
      path: relative(rootDir, filePath),
      reason,
    })),
  };
}

// Absolute path of a document, or undefined when the document is not written yet. A repository
// that is not checked out is an error (requireAvailable), not a missing document.
function locateDocument(context: RepoResolverContext, path: string): string | undefined {
  const location = resolveRepoPathValue(context, path);
  requireAvailable(location, path);
  return existsSync(location.absolutePath) ? location.absolutePath : undefined;
}

function resolveDocument(context: RepoResolverContext, path: string): string {
  const absolute = locateDocument(context, path);
  if (!absolute) throw new Error(`document ${path} does not exist`);
  return absolute;
}

function commitsSince(root: string, path: string, since: string): EvidenceCommit[] {
  try {
    const output = execFileSync(
      "git",
      ["log", `--since=${since}`, "--format=%h%x09%cI%x09%s", "--", path === "." ? "." : path],
      { cwd: root, env: gitEnvironment(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return output
      .split("\n")
      .filter((line) => line.length > 0)
      .map((line) => {
        const [hash = "", date = "", ...subject] = line.split("\t");
        return { hash, date, subject: subject.join("\t") };
      });
  } catch {
    // Not a Git checkout (or no history): the change is reported without commits.
    return [];
  }
}

function compareEvidence(
  document: EvidenceDocument,
  baseline: EvidenceBaseline,
  context: RepoResolverContext,
): { evidence: StaleEvidence[]; unavailable: string[] } {
  const recorded = new Map(baseline.refs.map((ref) => [evidenceKey(ref), ref]));
  const evidence: StaleEvidence[] = [];
  const unavailable: string[] = [];
  for (const ref of document.refs) {
    const before = recorded.get(evidenceKey(ref));
    recorded.delete(evidenceKey(ref));
    const current = currentEvidence(ref, context);
    if ("unavailable" in current) {
      unavailable.push(current.unavailable);
      continue;
    }
    if (before?.hash === current.hash) continue;
    evidence.push({
      path: ref.path,
      ...(ref.symbol ? { symbol: ref.symbol } : {}),
      change: before ? "changed" : "added",
      commits: commitsSince(current.location.root, current.location.path, baseline.recorded_at),
    });
  }
  for (const ref of recorded.values()) {
    evidence.push({
      path: ref.path,
      ...(ref.symbol ? { symbol: ref.symbol } : {}),
      change: "removed",
      commits: [],
    });
  }
  return { evidence, unavailable };
}

function readBaseline(resultPath: string, rootDir: string): EvidenceBaseline | undefined {
  try {
    return readGradeResult(resultPath)?.evidence_baseline;
  } catch (error) {
    throw new Error(`${relative(rootDir, resultPath)}: ${errorSummary(error)}`, { cause: error });
  }
}

export function traceStale(opts: { rootDir: string; project?: string }): TraceStaleReport {
  const projectId = selectProjectId(opts.rootDir, opts.project);
  const context = repoResolverContextForProject(opts.rootDir, projectId);
  const { documents, skippedCatalogs } = evidenceDocuments(opts.rootDir, projectId);
  const report: TraceStaleReport = {
    checked: 0,
    stale: [],
    noBaseline: [],
    notCreated: [],
    unavailable: [],
    skippedCatalogs,
  };
  for (const document of documents) {
    const entry = { path: document.path, localId: document.localId };
    let baseline: EvidenceBaseline | undefined;
    try {
      const documentPath = locateDocument(context, document.path);
      if (!documentPath) {
        report.notCreated.push(entry);
        continue;
      }
      const resultPath = gradeResultPathForDocument({
        documentPath,
        project: projectId,
        rootDir: opts.rootDir,
      });
      baseline = readBaseline(resultPath, opts.rootDir);
    } catch (err) {
      report.unavailable.push({
        ...entry,
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }
    if (!baseline) {
      report.noBaseline.push(entry);
      continue;
    }
    report.checked += 1;
    const compared = compareEvidence(document, baseline, context);
    for (const message of compared.unavailable) report.unavailable.push({ ...entry, message });
    if (compared.evidence.length === 0) continue;
    const { recorded_at, method, run_id, by, reason } = baseline;
    report.stale.push({
      ...entry,
      baseline: {
        recorded_at,
        method,
        ...(run_id ? { run_id } : {}),
        ...(by ? { by } : {}),
        ...(reason ? { reason } : {}),
      },
      evidence: compared.evidence,
    });
  }
  return report;
}

function evidenceLabel(evidence: { path: string; symbol?: string }): string {
  return evidence.symbol ? `${evidence.path} (symbol ${evidence.symbol})` : evidence.path;
}

export function skippedCatalogLines(
  skippedCatalogs: readonly SkippedCatalog[],
  locale?: OutputLocale,
): string[] {
  const t = traceTranslator(locale);
  return skippedCatalogs.map((entry) => t("skipped.catalog", entry));
}

/** Text report. Documents without a baseline are listed only with `verbose` (they are many). */
export function formatTraceStaleReport(
  report: TraceStaleReport,
  verbose = false,
  locale?: OutputLocale,
): string {
  const lines = skippedCatalogLines(report.skippedCatalogs, locale);
  for (const document of report.stale) {
    const { baseline } = document;
    const how =
      baseline.method === "grade"
        ? `grade${baseline.run_id ? ` run ${baseline.run_id}` : ""}${baseline.by ? ` by ${baseline.by}` : ""}`
        : `confirm by ${baseline.by ?? "-"}: ${baseline.reason ?? "-"}`;
    lines.push(
      `stale: ${document.path} [${document.localId}] baseline ${baseline.recorded_at} (${how})`,
    );
    for (const evidence of document.evidence) {
      lines.push(`  ${evidence.change}: ${evidenceLabel(evidence)}`);
      if (evidence.change !== "removed" && evidence.commits.length === 0) {
        lines.push(
          "    (no commit after the baseline; the change is uncommitted or older history)",
        );
      }
      for (const commit of evidence.commits) {
        lines.push(`    ${commit.hash} ${commit.date} ${commit.subject}`);
      }
    }
  }
  for (const entry of report.unavailable) {
    lines.push(`unavailable: ${entry.path} [${entry.localId}] ${entry.message}`);
  }
  if (verbose && report.noBaseline.length > 0) {
    lines.push("no baseline (not passed by grade nor confirmed):");
    for (const entry of report.noBaseline) lines.push(`  - ${entry.path} [${entry.localId}]`);
  }
  lines.push(
    `Summary: checked=${report.checked} stale=${report.stale.length} no-baseline=${report.noBaseline.length} not-created=${report.notCreated.length} unavailable=${report.unavailable.length} skipped-catalogs=${report.skippedCatalogs.length}`,
  );
  return `${lines.join("\n")}\n`;
}

/**
 * Record a baseline for a document a person decided needs no change. The grade result must
 * exist: the baseline lives in it, next to the verdict it qualifies.
 */
export async function traceConfirm(opts: {
  rootDir: string;
  path: string;
  reason: string;
  by: string;
  project?: string;
  now?: Date;
}): Promise<{ resultPath: string; baseline: EvidenceBaseline }> {
  const reason = opts.reason.trim();
  const by = opts.by.trim();
  if (!reason) throw new Error("--reason must not be empty");
  if (!by) throw new Error("--by must not be empty");
  const projectId = selectProjectId(opts.rootDir, opts.project);
  const context = repoResolverContextForProject(opts.rootDir, projectId);
  const documentPath = resolveDocument(context, opts.path);
  const { documents, skippedCatalogs } = evidenceDocuments(opts.rootDir, projectId);
  const document = documents.find((candidate) => {
    try {
      return resolveDocument(context, candidate.path) === documentPath;
    } catch {
      return false;
    }
  });
  if (!document) {
    const t = traceTranslator(getOutputLocale(loadConfig(opts.rootDir).config));
    const files = skippedCatalogs.map((entry) => `${entry.path}: ${entry.reason}`).join("; ");
    throw new Error(
      `${opts.path}: no catalog deliverable with evidence_refs has this path` +
        (files ? `; ${t("skipped.notFoundWithCatalogs", { files })}` : ""),
    );
  }
  const resultPath = gradeResultPathForDocument({
    documentPath,
    project: projectId,
    rootDir: opts.rootDir,
  });
  const result = readGradeResult(resultPath);
  if (!result) {
    throw new Error(`${opts.path}: no grade result (${resultPath}); grade the document first`);
  }
  const baseline = buildEvidenceBaseline({
    refs: document.refs,
    context,
    contentHash: gradeContentHash(readFileSync(documentPath, "utf8")),
    recordedAt: (opts.now ?? new Date()).toISOString(),
    method: "confirm",
    by,
    reason,
  });
  await writeGradeResult(resultPath, { ...result, evidence_baseline: baseline });
  return { resultPath, baseline };
}

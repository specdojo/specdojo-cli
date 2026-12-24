// Evidence baselines (PJR-QTTK): the implementation hashes a document was last checked against.
// grade records one on pass, trace confirm records one with a reason, trace stale compares it.
import type { EvidenceRef } from "./catalog-render.js";
import { excludedPathsIn } from "./evidence-exclude.js";
import { evidenceHash } from "./evidence-hash.js";
import type { EvidenceBaseline, EvidenceBaselineRef } from "./grade-result.js";
import {
  requireAvailable,
  resolveRepoPathValue,
  type RepoResolverContext,
  type ResolvedRepoLocation,
} from "./repo-resolver.js";

export type CurrentEvidence =
  | { ref: EvidenceRef; location: ResolvedRepoLocation; hash: string }
  | { ref: EvidenceRef; unavailable: string };

/** Resolve and hash one evidence ref; a repository that is not checked out is unavailable. */
export function currentEvidence(ref: EvidenceRef, context: RepoResolverContext): CurrentEvidence {
  try {
    const location = resolveRepoPathValue(context, ref.path);
    requireAvailable(location, ref.path);
    const excluded = excludedPathsIn(context, location);
    return { ref, location, hash: evidenceHash(location.absolutePath, ref.symbol, excluded) };
  } catch (err) {
    return { ref, unavailable: err instanceof Error ? err.message : String(err) };
  }
}

export function evidenceKey(ref: { path: string; symbol?: string }): string {
  return ref.symbol ? `${ref.path}#${ref.symbol}` : ref.path;
}

/**
 * Build a baseline from the current evidence. Throws when a ref cannot be hashed (its repository
 * is not checked out), because a baseline without that ref could never report it as stale.
 */
export function buildEvidenceBaseline(opts: {
  refs: readonly EvidenceRef[];
  context: RepoResolverContext;
  contentHash: string;
  recordedAt: string;
  method: EvidenceBaseline["method"];
  runId?: string;
  by?: string;
  reason?: string;
}): EvidenceBaseline {
  const refs: EvidenceBaselineRef[] = opts.refs.map((ref) => {
    const current = currentEvidence(ref, opts.context);
    if ("unavailable" in current) throw new Error(current.unavailable);
    return { path: ref.path, ...(ref.symbol ? { symbol: ref.symbol } : {}), hash: current.hash };
  });
  return {
    recorded_at: opts.recordedAt,
    method: opts.method,
    ...(opts.runId ? { run_id: opts.runId } : {}),
    ...(opts.by ? { by: opts.by } : {}),
    ...(opts.reason ? { reason: opts.reason } : {}),
    content_hash: opts.contentHash,
    refs,
  };
}

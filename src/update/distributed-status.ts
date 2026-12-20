import { readDistributedFiles } from "../shared/distributed-files.js";
import { collectGeneratedDriftCandidates } from "./generated-drift.js";
import {
  collectDriftCandidates,
  detectProvidersInUse,
  type DriftCandidate,
} from "./scaffold-drift.js";

// `doctor` が示す、配った写しと入っている版の原本との違いの集計（PJR-YZEV）。
// 版を上げずに `update --files-only` で確かめるのと同じ比べ方をする。

export interface DistributedFilesStatus {
  /** 入っている版の原本と違う写し。 */
  candidates: DriftCandidate[];
  /** 配ったまま手を加えていない写し（記録のハッシュと同じ）。 */
  unchanged: number;
  /** 手を加えた写し（記録のハッシュと違う）。 */
  edited: number;
  /** 記録が無く由来の分からない写し。 */
  unknown: number;
}

export async function distributedFilesStatus(
  repoRoot: string,
  packageRoot: string,
): Promise<DistributedFilesStatus> {
  const record = readDistributedFiles(repoRoot);
  const providers = await detectProvidersInUse({ packageRoot, repoRoot });
  const providerCandidates = await collectDriftCandidates({
    packageRoot,
    repoRoot,
    providers,
    record,
  });
  const generated = await collectGeneratedDriftCandidates({
    repoRoot,
    nextRoot: packageRoot,
    record,
  });
  // 無い写しは、利用者が消したものと見分けられないため数えない（違う写しだけを知らせる）。
  const candidates = [...providerCandidates, ...generated.candidates].filter(
    (candidate) => candidate.kind === "changed" || candidate.reviewReason !== undefined,
  );
  const unchanged = candidates.filter((candidate) => candidate.origin === "stale").length;
  const edited = candidates.filter((candidate) => candidate.origin === "modified").length;
  return { candidates, unchanged, edited, unknown: candidates.length - unchanged - edited };
}

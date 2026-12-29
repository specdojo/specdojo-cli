// autopilot だけを変える update の判定（PJR-4H83）。予約名 `coordinator-orchestrator` に許す update と、
// 別の project・別のリポジトリへ委ねてよい update は、この判定を共有する。
import { COORDINATOR_REGISTER_ACTOR } from "../shared/specdojo-members.js";

/** autopilot だけを変える update で、指定してよいオプション（commander の名前）。 */
export const AUTOPILOT_UPDATE_OPTION_KEYS: readonly string[] = [
  "autopilot",
  "approvalRef",
  "id",
  "by",
  "reason",
  "dryRun",
  "project",
  "commit",
  "noCommit",
  "push",
  "message",
];

/** `--autopilot` を含み、ほかに項目の値を変えるオプションを持たない update か。 */
export function isAutopilotOnlyUpdate(opts: Record<string, unknown>): boolean {
  return (
    opts.autopilot !== undefined &&
    Object.entries(opts).every(
      ([key, value]) =>
        value === undefined ||
        // `--no-read-only` の false は宣言を外す更新なので、指定なしと同じに扱わない。
        (value === false && key !== "readOnly") ||
        AUTOPILOT_UPDATE_OPTION_KEYS.includes(key),
    )
  );
}

/**
 * 統括の付与（`--by coordinator-orchestrator` の autopilot だけの update）か。別の project・別の
 * リポジトリへ委ねてよい update はこれだけで、ほかの update は今までどおり拒否する。
 */
export function isCoordinatorAutopilotUpdate(
  command: string,
  opts: Record<string, unknown>,
): boolean {
  const by = typeof opts.by === "string" ? opts.by.trim() : "";
  const actor = by || process.env.SPECDOJO_ACTOR?.trim() || "";
  return (
    command === "update" && actor === COORDINATOR_REGISTER_ACTOR && isAutopilotOnlyUpdate(opts)
  );
}

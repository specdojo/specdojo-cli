// `register_sync` は 0.19.0 で外した（PJR-0FSB）。共有の設定・手元の設定のどちらに残っていても
// 読み込みを止め、`sync` への書き換え方と移行の手順の場所を示す。

/** Guide that holds the steps moving a project from the removed `register_sync` to `sync`. */
export const REGISTER_SYNC_MIGRATION_URL =
  "https://docs.specdojo.org/ja/specdojo/guides/register-operation-guide.html";

/** Title of the guide section with the migration steps. */
export const REGISTER_SYNC_MIGRATION_SECTION =
  "専用ブランチを register_sync から sync へ移し替える";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The `sync` value that replaces a `register_sync` value (its `enabled` and `remote`). */
export function syncReplacementFor(value: unknown): Record<string, unknown> {
  const legacy = isRecord(value) ? value : {};
  const replacement: Record<string, unknown> = {};
  if (legacy.enabled !== undefined) replacement.enabled = legacy.enabled;
  if (typeof legacy.remote === "string") replacement.remote = legacy.remote;
  return replacement;
}

/**
 * Error text for a `register_sync` key at `at` (for example `projects.prj-0001`). Names the
 * `sync` value that replaces it and the migration steps that bring the old branch's entries over.
 */
export function removedRegisterSyncMessage(at: string, value: unknown): string {
  const customBranch =
    isRecord(value) && typeof value.branch === "string" && value.branch.trim()
      ? ` register_sync.branch ("${value.branch}") has no single replacement: name the branches ` +
        `in sync.branches.register.branch and sync.branches.exec-events.branch instead.`
      : "";
  return (
    `${at}.register_sync was removed in specdojo 0.19.0. Replace it with ` +
    `"sync": ${JSON.stringify(syncReplacementFor(value))}.${customBranch} ` +
    `Before switching, take every entry on the old register branch (unpublished ones included) ` +
    `into the integration branch; specdojo 0.19.0 no longer reads that branch. ` +
    `Steps: "${REGISTER_SYNC_MIGRATION_SECTION}" in ${REGISTER_SYNC_MIGRATION_URL}`
  );
}

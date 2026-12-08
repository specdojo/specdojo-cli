// 項目 ID をそのまま名前にした run のディレクトリを、run ID の規則に合わせて移す（PJR-0E58）。
//
// 昔の schedule の run は run ID がタスク ID と同じ（時刻を持たない）だったため、
// `migrate-run-records` で `runs/<出どころ>/<項目 ID>/<項目 ID>/` に移り、項目 ID を繰り返す。
// これを `runs/<出どころ>/<項目 ID>/<UTC>-<識別子>/` へ移す。時刻は result の `started_at`
// （無ければ `completed_at`）、識別子は昔の名前から決まった形で作る（itemNamedRunIdentifier）。
// 乱数も時計も使わないため、何度流しても同じ名前になり、読む側は昔の名前から移した先を見つける
// （resolveRunRecordRef・runRecordPaths）。
// 移動は作業ツリーの rename で、stage は呼び出し側（migrate-records）が行う。
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { retainedItems } from "../exec/shorten-run-dirs.js";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { itemNamedRunDirectory, runRecordsDirectory } from "../shared/run-records.js";

// Job runs have their own naming (PJR-HXZ9) and are moved by `exec shorten-run-dirs`.
const ORIGINS = ["register", "schedule"] as const;
const REFERENCE_EXTENSIONS = new Set([".json", ".jsonl", ".md", ".yaml", ".yml"]);
const RUN_REFERENCE =
  /runs\/(register|schedule|job)\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)(?![A-Za-z0-9._-])/g;

export type ItemNamedRunMigration = {
  /** Run directories (repository-relative). */
  moves: { from: string; to: string }[];
  /** Files whose references are rewritten, at their path before the move. */
  updates: { path: string; content: string }[];
  skipped: { path: string; reason: string }[];
  /** Files on a sync branch that reference a moved run; left unchanged and read through. */
  keptReferences: string[];
};

const posix = (path: string): string => path.split(sep).join("/");

function directories(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function filesBelow(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const child = join(path, entry.name);
      return entry.isDirectory() ? filesBelow(child) : entry.isFile() ? [child] : [];
    });
}

/** `started_at`, else `completed_at`, of the run's result as an ISO string. */
function runStartedAt(directory: string): string {
  const resultPath = join(directory, "result.md");
  if (!existsSync(resultPath)) throw new Error("result.md is missing; cannot date the run");
  const fm = readSpecdojoNamespace(readFileSync(resultPath, "utf8"));
  for (const key of ["started_at", "completed_at"]) {
    const value = fm[key];
    const time =
      value instanceof Date ? value : typeof value === "string" ? new Date(value) : undefined;
    if (time && Number.isFinite(time.getTime())) return time.toISOString();
  }
  throw new Error("result.md has no valid started_at or completed_at");
}

export type ItemNamedRunMigrationOptions = {
  /** Repo-relative paths that must not be rewritten (files owned by a sync branch). */
  keepReferences?: (path: string) => boolean;
};

/** Plan the moves and reference updates; nothing is written. */
export function planItemNamedRunMigration(
  repoRoot: string,
  executionPath: string,
  projectId?: string,
  options: ItemNamedRunMigrationOptions = {},
): ItemNamedRunMigration {
  const root = resolve(repoRoot);
  const execution = resolve(executionPath);
  const runs = runRecordsDirectory(execution);
  const repoRef = (path: string) => posix(relative(root, path));
  const isRetained = retainedItems(root, projectId);
  const plan: ItemNamedRunMigration = { moves: [], updates: [], skipped: [], keptReferences: [] };
  const renamed = new Map<string, string>();
  for (const origin of ORIGINS) {
    for (const item of directories(join(runs, origin))) {
      const itemDirectory = join(runs, origin, item);
      const from = join(itemDirectory, item);
      if (!existsSync(from) || filesBelow(from).length === 0) continue;
      if (isRetained(item)) {
        plan.skipped.push({ path: repoRef(from), reason: "retained exec worktree" });
        continue;
      }
      let target: string;
      try {
        target = itemNamedRunDirectory(item, runStartedAt(from));
      } catch (error) {
        plan.skipped.push({
          path: repoRef(from),
          reason: error instanceof Error ? error.message : String(error),
        });
        continue;
      }
      if (existsSync(join(itemDirectory, target))) {
        plan.skipped.push({ path: repoRef(from), reason: `destination exists: ${target}` });
        continue;
      }
      plan.moves.push({ from: repoRef(from), to: repoRef(join(itemDirectory, target)) });
      renamed.set(`${origin}/${item}/${item}`, `${origin}/${item}/${target}`);
    }
  }
  if (renamed.size === 0) return plan;
  // Rewrite only the exact `runs/<origin>/<item>/<run>` segment; log bodies stay as captured.
  for (const path of filesBelow(execution)) {
    if (!REFERENCE_EXTENSIONS.has(extname(path))) continue;
    const original = readFileSync(path, "utf8");
    const content = original.replace(
      RUN_REFERENCE,
      (match, origin: string, item: string, run: string) => {
        const target = renamed.get(`${origin}/${item}/${run}`);
        return target ? `runs/${target}` : match;
      },
    );
    if (content === original) continue;
    if (options.keepReferences?.(repoRef(path))) plan.keptReferences.push(repoRef(path));
    else plan.updates.push({ path: repoRef(path), content });
  }
  return plan;
}

/** Write the reference updates, then rename the run directories. */
export function applyItemNamedRunMigration(repoRoot: string, plan: ItemNamedRunMigration): void {
  for (const move of plan.moves) {
    if (existsSync(join(repoRoot, move.to)))
      throw new Error(`Run directory destination already exists: ${move.to}`);
    if (!existsSync(join(repoRoot, move.from)))
      throw new Error(`Run directory source is gone: ${move.from}`);
  }
  for (const update of plan.updates)
    writeFileSync(join(repoRoot, update.path), update.content, "utf8");
  for (const move of plan.moves) {
    mkdirSync(dirname(join(repoRoot, move.to)), { recursive: true });
    renameSync(join(repoRoot, move.from), join(repoRoot, move.to));
  }
}

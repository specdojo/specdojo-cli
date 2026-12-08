import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Command } from "commander";
import { gitEnvironment } from "../shared/git.js";
import { compactUtc } from "../shared/run-records.js";
import {
  getProjectExecutionPath,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { comparisonDir, isComparisonId, trialsRoot } from "../exec/trial-layout.js";

type Move = { from: string; to: string };
export type TrialMigration = {
  comparisons: { from: string; to: string; legacy_comparison_id: string; comparison_id: string }[];
  moves: Move[];
  updates: { path: string; content: string }[];
  skipped: { path: string; reason: string }[];
};

const posix = (path: string) => path.split(sep).join("/");
const GIT_MAX_BUFFER = 256 * 1024 * 1024;

function listFilesRecursive(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Migration path is a symlink: ${path}`);
    return entry.isDirectory() ? listFilesRecursive(path) : entry.isFile() ? [path] : [];
  });
}

/**
 * The legacy generated id ends with 8 hex digits (`PJR-0FCT-<ISO>-07ab8891`) and keeps them.
 * A hand-written id (`wje6-gemma31`) has no random part, so the first 8 hex digits of its
 * SHA-256 are used; dry-run and apply therefore name the same destination.
 */
export function migratedComparisonId(legacyId: string, createdAt: string): string {
  if (isComparisonId(legacyId)) return legacyId;
  const random =
    /-([0-9a-f]{8})$/.exec(legacyId)?.[1] ??
    createHash("sha256").update(legacyId).digest("hex").slice(0, 8);
  return `${compactUtc(createdAt)}-${random}`;
}

function rewriteStrings(value: unknown, rewrite: (text: string) => string): unknown {
  if (typeof value === "string") return rewrite(value);
  if (Array.isArray(value)) return value.map((item) => rewriteStrings(item, rewrite));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rewriteStrings(item, rewrite)]),
    );
  }
  return value;
}

function recordString(record: Record<string, unknown>, key: string, path: string): string {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`Missing ${key}: ${path}`);
  return value;
}

/** Plan every move and reference update before touching the work tree. */
export function planTrialMigration(repoRoot: string, executionPath: string): TrialMigration {
  const root = resolve(repoRoot);
  const execution = resolve(executionPath);
  const repoRef = (path: string) => posix(relative(root, path));
  const trials = trialsRoot(execution);
  const migration: TrialMigration = { comparisons: [], moves: [], updates: [], skipped: [] };
  if (!existsSync(trials)) return migration;
  if (lstatSync(trials).isSymbolicLink()) throw new Error(`Migration path is a symlink: ${trials}`);
  const destinations = new Set<string>();
  const entries = readdirSync(trials, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const legacyDir = join(trials, entry.name);
    const recordPath = join(legacyDir, "comparison.json");
    // Directories without comparison.json are item directories of the current layout.
    if (!entry.isDirectory() || !existsSync(recordPath)) continue;
    try {
      const record = JSON.parse(readFileSync(recordPath, "utf8")) as Record<string, unknown>;
      const legacyId = recordString(record, "comparison_id", repoRef(recordPath));
      const taskId = recordString(record, "task_id", repoRef(recordPath));
      const createdAt = recordString(record, "created_at", repoRef(recordPath));
      const comparisonId = migratedComparisonId(legacyId, createdAt);
      const targetDir = comparisonDir(execution, taskId, comparisonId);
      if (existsSync(targetDir) || destinations.has(repoRef(targetDir))) {
        throw new Error(`Migration destination already exists: ${repoRef(targetDir)}`);
      }
      destinations.add(repoRef(targetDir));
      const oldPairs = `${repoRef(legacyDir)}/trials/`;
      const oldRoot = `${repoRef(legacyDir)}/`;
      const newRoot = `${repoRef(targetDir)}/`;
      const rewrite = (text: string): string =>
        text.startsWith(oldPairs)
          ? `${newRoot}${text.slice(oldPairs.length)}`
          : text.startsWith(oldRoot)
            ? `${newRoot}${text.slice(oldRoot.length)}`
            : text;
      for (const file of listFilesRecursive(legacyDir).sort()) {
        const to = rewrite(repoRef(file));
        if (destinations.has(to)) throw new Error(`Migration destination collides: ${to}`);
        destinations.add(to);
        migration.moves.push({ from: repoRef(file), to });
        if (!file.endsWith(".json")) continue;
        const original = readFileSync(file, "utf8");
        const parsed = JSON.parse(original) as unknown;
        let updated = rewriteStrings(parsed, rewrite);
        if (file === recordPath) {
          const rest = { ...(updated as Record<string, unknown>) };
          delete rest.comparison_id;
          updated = {
            schema_version: rest.schema_version,
            comparison_id: comparisonId,
            ...(legacyId === comparisonId ? {} : { legacy_comparison_id: legacyId }),
            ...rest,
          };
        }
        const content = `${JSON.stringify(updated, null, 2)}\n`;
        if (content !== original) migration.updates.push({ path: to, content });
      }
      migration.comparisons.push({
        from: repoRef(legacyDir),
        to: repoRef(targetDir),
        legacy_comparison_id: legacyId,
        comparison_id: comparisonId,
      });
    } catch (error) {
      migration.skipped.push({
        path: repoRef(legacyDir),
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  migration.moves.sort((a, b) => a.from.localeCompare(b.from));
  return migration;
}

function git(repoRoot: string, args: string[]): string {
  const result = spawnSync("git", args, {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER,
  });
  if (result.error) throw new Error(`git ${args[0]} failed: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
}

/** Recheck sources and destinations right before moving, including a plan made earlier. */
export function preflightTrialMigration(repoRoot: string, plan: TrialMigration): void {
  if (plan.skipped.length) {
    throw new Error("Unresolved legacy comparisons; inspect skipped reasons first");
  }
  if (!plan.moves.length) return;
  const tracked = new Set(
    git(repoRoot, [
      "ls-files",
      "-z",
      "--",
      ...plan.comparisons.map(({ from }) => `:(literal)${from}`),
    ]).split("\0"),
  );
  for (const move of plan.moves) {
    for (const path of [move.from, move.to]) {
      const rel = relative(resolve(repoRoot), resolve(repoRoot, path));
      if (isAbsolute(path) || rel === ".." || rel.startsWith(`..${sep}`)) {
        throw new Error(`Migration path outside repository: ${path}`);
      }
    }
    if (!tracked.has(move.from)) throw new Error(`Migration source is not tracked: ${move.from}`);
    if (existsSync(join(repoRoot, move.to))) {
      throw new Error(`Migration destination already exists: ${move.to}`);
    }
  }
}

/** Move with `git mv` and stage rewritten records. Never commits. */
export function applyTrialMigration(repoRoot: string, plan: TrialMigration): void {
  preflightTrialMigration(repoRoot, plan);
  for (const move of plan.moves) {
    mkdirSync(dirname(join(repoRoot, move.to)), { recursive: true });
    git(repoRoot, ["mv", "--", move.from, move.to]);
  }
  for (const update of plan.updates) writeFileSync(join(repoRoot, update.path), update.content);
  if (plan.updates.length) {
    git(repoRoot, ["add", "--", ...plan.updates.map(({ path }) => `:(literal)${path}`)]);
  }
  for (const { from } of plan.comparisons) removeEmptyDirectories(join(repoRoot, from));
}

/** `git mv` leaves the emptied legacy directories; remove only directories that are empty. */
function removeEmptyDirectories(directory: string): void {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) removeEmptyDirectories(join(directory, entry.name));
  }
  if (readdirSync(directory).length === 0) rmdirSync(directory);
}

export function migrationMain(args = process.argv.slice(2)): void {
  new Command()
    .name("node node_modules/specdojo/dist/migrations/migrate-trial-records.js")
    .description(
      "Move legacy exec/trials/<comparison>/trials/<pair>/ records to exec/trials/<item ID>/<UTC>-<rand>/<pair>/ using git mv (stages; does not commit)",
    )
    .option(
      "--project <id>",
      "Project in .specdojo/specdojo.config.json (default: current project)",
    )
    .option("--dry-run", "List moves and reference updates without moving files", false)
    .action((opts: { project?: string; dryRun: boolean }) => {
      try {
        const root = specdojoRootDir();
        const config = JSON.parse(
          readFileSync(join(root, ".specdojo/specdojo.config.json"), "utf8"),
        ) as SpecDojoConfig;
        const projectId =
          opts.project?.trim() ||
          process.env.SPECDOJO_PROJECT?.trim() ||
          config.current_project ||
          Object.keys(config.projects ?? {})[0];
        const project = config.projects?.[projectId];
        if (!project) throw new Error(`Unknown project: ${projectId}`);
        const execution = resolve(root, getProjectExecutionPath(project));
        const rel = relative(root, execution);
        if (rel === ".." || rel.startsWith(`..${sep}`)) {
          throw new Error("Execution path outside repository");
        }
        const plan = planTrialMigration(root, execution);
        process.stdout.write(
          `${JSON.stringify({ ...plan, updates: plan.updates.map(({ path }) => path) }, null, 2)}\n`,
        );
        if (opts.dryRun) preflightTrialMigration(root, plan);
        else applyTrialMigration(root, plan);
      } catch (error) {
        process.stderr.write(
          `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve migration precondition; ref=${opts.project ?? "current project"}\n`,
        );
        process.exitCode = 1;
      }
    })
    .parse(args, { from: "user" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  migrationMain();
}

import { spawnSync } from "node:child_process";
import {
  accessSync,
  closeSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Command } from "commander";
import { pathToFileURL } from "node:url";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { gitEnvironment } from "../shared/git.js";
import { rebasePlanConventions } from "../shared/plan-conventions.js";
import { recordIdentity, taskRecordPaths } from "../shared/run-records.js";
import {
  getProjectExecutionPath,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { qualifyTaskId } from "../exec/shared.js";
import { listRegisteredWorktrees, worktreeNameFromTaskId } from "../exec/worktree.js";

type Move = { from: string; to: string };
type Pair = { stem: string; task: string; plan?: string; result?: string; human?: boolean };
type Group = { task: string; run: string; files: string[]; refs: string[]; updated: string };
export type RecordMigration = {
  moves: Move[];
  updates: { path: string; content: string }[];
  missing: {
    stem: string;
    missing: "plan" | "result" | "plan-and-result";
    files: string[];
    reason: string;
  }[];
  skipped: { path: string; reason: string }[];
};
const posix = (path: string) => path.split(sep).join("/");
const json = (path: string): Record<string, unknown> => JSON.parse(readFileSync(path, "utf8"));
// Historical projects can have more than 1 MiB of tracked record paths (PJR-WG00).
// Keep the same ceiling as validate-records-commit for every Git call in this script.
const GIT_MAX_BUFFER = 256 * 1024 * 1024;

function rejectRetainedWorktrees(root: string, tasks: Iterable<string>, projectId?: string): void {
  const targets = [...tasks];
  if (!targets.length) return;
  for (const worktree of listRegisteredWorktrees(root)) {
    if (!worktree.branch?.startsWith("exec/") || !existsSync(worktree.path)) continue;
    for (const task of targets) {
      const names = [task, recordIdentity(task).itemId].map(worktreeNameFromTaskId);
      const branchTask = worktree.branch.slice("exec/".length);
      if (
        names.some(
          (name) =>
            branchTask === name ||
            (projectId
              ? branchTask === worktreeNameFromTaskId(qualifyTaskId(projectId, name))
              : branchTask.endsWith(`-${name}`)),
        )
      )
        throw new Error(
          `Migration target ${task} has a retained exec worktree: ${worktree.path} (${worktree.branch}). Finish or discard the run and remove its worktree before migrating`,
        );
    }
  }
}

/** Never follow a symlink while inspecting historical artifacts. */
function listFilesRecursive(directory: string): string[] {
  if (!existsSync(directory)) return [];
  if (!lstatSync(directory).isDirectory())
    throw new Error(`Expected a regular directory: ${directory}`);
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Migration path is a symlink: ${path}`);
    return entry.isDirectory() ? listFilesRecursive(path) : entry.isFile() ? [path] : [];
  });
}

/** Retain formatting and every non-reference value, including historical change paths. */
function rewriteJsonPaths(source: string, rewrite: (value: string) => string): string {
  JSON.parse(source);
  const stack: { field: string; key: string }[] = [];
  return source.replace(/"(?:[^"\\]|\\.)*"|[{}[\]]/g, (token, offset: number) => {
    const parent = stack.at(-1);
    if (token === "{" || token === "[") {
      stack.push({ field: parent?.key ?? "", key: "" });
    } else if (token === "}" || token === "]") {
      stack.pop();
    } else if (/^\s*:/.test(source.slice(offset + token.length))) {
      if (parent) parent.key = JSON.parse(token) as string;
    } else if (
      parent &&
      (/(?:_ref|_path)$/.test(parent.key) ||
        (parent.key === "path" && stack.some((frame) => frame.field === "log_refs")))
    ) {
      return JSON.stringify(rewrite(JSON.parse(token) as string));
    }
    return token;
  });
}

/** Plan first, validate every destination, then mutate. No clock or random identity is used. */
export function planRecordMigration(
  repoRoot: string,
  executionPath: string,
  projectId?: string,
): RecordMigration {
  const root = resolve(repoRoot);
  const execution = resolve(executionPath);
  const repoRef = (path: string) => posix(relative(root, path));
  const skipped: RecordMigration["skipped"] = [];
  const pairs = new Map<string, Pair>();
  for (const kind of ["plan", "result"] as const) {
    for (const path of listFilesRecursive(join(execution, "exec", `${kind}s`)).sort()) {
      try {
        if (!path.endsWith(`-${kind}.md`)) throw new Error("Unknown legacy record name");
        const stem = basename(path).replace(new RegExp(`-${kind}\\.md$`), "");
        const fm = readSpecdojoNamespace(readFileSync(path, "utf8"));
        if (typeof fm.task_id !== "string" || !fm.task_id.trim())
          throw new Error("Missing task_id; cannot determine item");
        const pair = pairs.get(stem) ?? { stem, task: fm.task_id };
        if (pair[kind] || pair.task !== fm.task_id) throw new Error(`Ambiguous pair: ${stem}`);
        taskRecordPaths(execution, pair.task, stem);
        pair[kind] = path;
        if (kind === "result" && fm.execution === "human") pair.human = true;
        pairs.set(stem, pair);
      } catch (error) {
        skipped.push({
          path: repoRef(path),
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  const evidenceRoot = join(execution, "exec", "evidence");
  const directories = new Map<string, string[]>();
  for (const path of listFilesRecursive(evidenceRoot).sort()) {
    const directory = dirname(path);
    directories.set(directory, [...(directories.get(directory) ?? []), path]);
  }
  const groups: Group[] = [];
  for (const [directory, files] of directories) {
    try {
      const parts = relative(evidenceRoot, directory).split(sep);
      if (parts.length !== 2) throw new Error(`Unknown evidence directory: ${directory}`);
      const metadata = ["pipeline-state.json", "evidence.json"]
        .map((name) => join(directory, name))
        .filter(existsSync)
        .map(json);
      const state = metadata.find((record) => record.artifacts);
      const artifacts = state?.artifacts as Record<string, string> | undefined;
      const task = metadata[0]?.task_id ?? parts[0];
      const run = metadata[0]?.run_id ?? parts[1];
      if (typeof task !== "string" || typeof run !== "string")
        throw new Error(`Invalid evidence identity: ${directory}`);
      if (metadata.some((record) => record.task_id !== task || record.run_id !== run))
        throw new Error(`Conflicting evidence identities: ${directory}`);
      taskRecordPaths(execution, task, run);
      groups.push({
        task,
        run,
        files,
        refs: Object.values(artifacts ?? {}).filter((value) => typeof value === "string"),
        updated: String(metadata[0]?.updated_at ?? run),
      });
    } catch (error) {
      skipped.push({
        path: repoRef(directory),
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // A retained exec worktree may still resume with the old paths and its own index.
  // Refuse even dry-runs before planning updates; stopped processes alone are insufficient.
  const tasks = new Set([...pairs.values(), ...groups].map(({ task }) => task));
  rejectRetainedWorktrees(root, tasks, projectId);

  const pairCandidates = new Map<string, Group[]>();
  const completePairs: Pair[] = [];
  const missingPairs: Pair[] = [];
  const claimedGroups = new Set<Group>();
  const excludedGroups = new Set<Group>();
  const pairCountByTask = new Map<string, number>();
  for (const pair of pairs.values())
    pairCountByTask.set(pair.task, (pairCountByTask.get(pair.task) ?? 0) + 1);

  for (const pair of pairs.values()) {
    // Exact checkpoint refs are authoritative. For pre-checkpoint records, associate only
    // an unambiguous task/pair; otherwise retain separate runs instead of guessing by time.
    const pairPaths = [
      pair.plan ?? join(execution, "exec", "plans", `${pair.stem}-plan.md`),
      pair.result ?? join(execution, "exec", "results", `${pair.stem}-result.md`),
    ];
    let candidates = groups.filter((group) =>
      group.refs.some((ref) =>
        pairPaths.some((path) => ref === repoRef(path) || ref === posix(relative(execution, path))),
      ),
    );
    if (candidates.length === 0)
      candidates = groups.filter(
        (group) => group.task === pair.task && group.refs.length === 0 && group.run === pair.stem,
      );
    if (candidates.length === 0 && pairCountByTask.get(pair.task) === 1)
      candidates = groups.filter((group) => group.task === pair.task && group.refs.length === 0);
    pairCandidates.set(pair.stem, candidates);

    const isComplete = Boolean(pair.result && (pair.plan || pair.human));
    if (isComplete) {
      completePairs.push(pair);
      for (const group of candidates) claimedGroups.add(group);
    } else {
      missingPairs.push(pair);
    }
  }
  for (const pair of missingPairs) {
    for (const group of pairCandidates.get(pair.stem) ?? []) {
      if (!claimedGroups.has(group)) excludedGroups.add(group);
    }
  }

  const virtualRefs: Move[] = [];
  const moves: Move[] = [];
  const add = (from: string, to: string) => moves.push({ from: repoRef(from), to: repoRef(to) });
  // Evidence that no complete plan/result pair claims (for example only `integrate.log`) would be
  // a run without plan and result in runs/, which `exec validate --records-only` rejects (PJR-0E58).
  const evidenceOnly: Group[] = [];
  for (const group of groups) {
    if (excludedGroups.has(group)) continue;
    if (!claimedGroups.has(group)) {
      evidenceOnly.push(group);
      continue;
    }
    const records = taskRecordPaths(execution, group.task, group.run);
    if (existsSync(records.directory))
      throw new Error(`Migration destination already exists: ${repoRef(records.directory)}`);
    for (const path of group.files) add(path, records.log(basename(path)));
    virtualRefs.push({ from: repoRef(dirname(group.files[0])), to: repoRef(records.directory) });
  }
  const missing: RecordMigration["missing"] = missingPairs.map((pair) => {
    const missingKind = pair.plan ? "result" : "plan";
    const leftFiles = [
      ...(pair.plan ? [repoRef(pair.plan)] : []),
      ...(pair.result ? [repoRef(pair.result)] : []),
      ...(pairCandidates.get(pair.stem) ?? [])
        .filter((group) => excludedGroups.has(group))
        .flatMap((group) => group.files.map(repoRef)),
    ].sort();
    return {
      stem: pair.stem,
      missing: missingKind,
      files: leftFiles,
      reason: `Missing ${missingKind}; left in legacy location to avoid incomplete run in runs/`,
    };
  });
  for (const group of evidenceOnly)
    missing.push({
      stem: group.run,
      missing: "plan-and-result",
      files: group.files.map(repoRef).sort(),
      reason:
        "Missing plan and result (evidence only); left in legacy location to avoid incomplete run in runs/",
    });
  for (const pair of completePairs) {
    const candidates = pairCandidates.get(pair.stem) ?? [];
    const latest = [...candidates]
      .sort((a, b) => a.updated.localeCompare(b.updated) || a.run.localeCompare(b.run))
      .at(-1);
    const records = taskRecordPaths(execution, pair.task, latest?.run ?? pair.stem);
    if (existsSync(records.directory))
      throw new Error(`Migration destination already exists: ${repoRef(records.directory)}`);
    if (pair.plan) add(pair.plan, records.plan);
    if (pair.result) add(pair.result, records.result);
    for (const kind of ["plan", "result"] as const) {
      if (!pair[kind])
        virtualRefs.push({
          from: repoRef(join(execution, "exec", `${kind}s`, `${pair.stem}-${kind}.md`)),
          to: repoRef(records[kind]),
        });
    }
  }
  moves.sort((a, b) => a.from.localeCompare(b.from));
  const destinations = new Set<string>();
  for (const move of moves) {
    if (destinations.has(move.to) || existsSync(join(root, move.to)))
      throw new Error(`Migration destination already exists: ${move.to}`);
    if (isAbsolute(move.to) || move.to.startsWith("../"))
      throw new Error(`Migration destination outside repository: ${move.to}`);
    destinations.add(move.to);
  }
  if (!moves.length) return { moves, updates: [], missing, skipped };

  // References can be repository-relative, execution-relative, or absolute under a previous
  // checkout. Match the execution suffix without changing prose, commands, IDs, or log bodies.
  const refs = new Map<string, string>();
  for (const move of [...moves, ...virtualRefs]) {
    refs.set(move.from, move.to);
    refs.set(
      posix(relative(execution, join(root, move.from))),
      posix(relative(execution, join(root, move.to))),
    );
  }
  const rewrite = (value: string): string => {
    const direct = refs.get(value);
    if (direct) return direct;
    for (let slash = value.indexOf("/"); slash >= 0; slash = value.indexOf("/", slash + 1)) {
      const target = refs.get(value.slice(slash + 1));
      if (target) return `${value.slice(0, slash + 1)}${target}`;
    }
    return value;
  };
  const updates: RecordMigration["updates"] = [];
  const targets = new Map(moves.map((move) => [move.from, move.to]));
  const structured = [
    ...moves.map((move) => join(root, move.from)),
    ...listFilesRecursive(join(execution, "jobs", "runs")),
  ];
  for (const path of structured) {
    if (!/\.(json|md)$/.test(path)) continue;
    const original = readFileSync(path, "utf8");
    let content = original;
    if (path.endsWith(".json")) {
      content = rewriteJsonPaths(original, rewrite);
    } else if (path.endsWith(".md")) {
      content = original.replace(/^---\r?\n[\s\S]*?\r?\n---/, (fm) =>
        fm.replace(
          /^(\s*[\w]+(?:_ref|_path):\s*)([^\r\n]+)$/gm,
          (_line, key: string, raw: string) => {
            const quote = raw.startsWith('"') ? '"' : raw.startsWith("'") ? "'" : "";
            const value = quote ? raw.slice(1, -1) : raw;
            return `${key}${quote}${rewrite(value)}${quote}`;
          },
        ),
      );
      if (path.endsWith("-plan.md"))
        content = rebasePlanConventions(content, path, join(root, targets.get(repoRef(path))!));
    }
    if (content !== original)
      updates.push({ path: targets.get(repoRef(path)) ?? repoRef(path), content });
  }
  return { moves, updates, missing, skipped };
}

/** Recheck all conditions at apply time, including plans prepared earlier. */
export function preflightRecordMigration(
  repoRoot: string,
  plan: RecordMigration,
  projectId?: string,
): void {
  if (plan.skipped.length)
    throw new Error("Unresolved legacy records; inspect skipped reasons first");
  if (!plan.moves.length && !plan.updates.length) return;
  rejectRetainedWorktrees(
    repoRoot,
    new Set(plan.moves.map(({ to }) => basename(dirname(dirname(to))))),
    projectId,
  );
  const recordRoots = new Set(
    plan.moves.flatMap(({ from, to }) => [
      from.slice(0, from.lastIndexOf("/exec/") + "/exec".length),
      // Include the destination tree to detect tracked files deleted from the worktree.
      dirname(dirname(dirname(dirname(to)))),
    ]),
  );
  const tracked = new Set(
    git(repoRoot, [
      "ls-files",
      "-z",
      "--",
      ...[...recordRoots].map((path) => `:(literal)${path}`),
    ]).split("\0"),
  );
  const destinations = new Set<string>();
  for (const move of plan.moves) {
    for (const path of [move.from, move.to]) {
      const rel = relative(resolve(repoRoot), resolve(repoRoot, path));
      if (isAbsolute(path) || rel === ".." || rel.startsWith(`..${sep}`))
        throw new Error(`Migration path outside repository: ${path}`);
      // Refuse symlinks in any existing ancestor, including dangling destination links.
      let current = resolve(repoRoot, path);
      while (current !== resolve(repoRoot)) {
        try {
          if (lstatSync(current).isSymbolicLink())
            throw new Error(`Migration path is a symlink: ${path}`);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
        current = dirname(current);
      }
    }
    if (!tracked.has(move.from)) throw new Error(`Migration source is not tracked: ${move.from}`);
    if (!lstatSync(join(repoRoot, move.from)).isFile())
      throw new Error(`Migration source is not a regular file: ${move.from}`);
    if (destinations.has(move.to) || existsSync(join(repoRoot, move.to)) || tracked.has(move.to))
      throw new Error(`Migration destination already exists: ${move.to}`);
    if (existsSync(dirname(join(repoRoot, move.to))))
      throw new Error(`Migration destination already exists: ${dirname(move.to)}`);
    destinations.add(move.to);
    let parent = dirname(join(repoRoot, move.to));
    while (!existsSync(parent)) parent = dirname(parent);
    if (!lstatSync(parent).isDirectory())
      throw new Error(`Migration destination parent is not a directory: ${parent}`);
    accessSync(parent, constants.W_OK | constants.X_OK);
  }
  const index = resolve(repoRoot, git(repoRoot, ["rev-parse", "--git-path", "index"]).trim());
  if (existsSync(index)) accessSync(index, constants.W_OK);
  // Opening the same lock Git uses probes the actual index directory, including worktrees.
  // Never remove a pre-existing lock and never rewrite the index during the probe.
  const lock = `${index}.lock`;
  let fd: number;
  try {
    fd = openSync(lock, "wx");
  } catch (error) {
    throw new Error(
      `Git index is not writable: ${lock}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  closeSync(fd);
  unlinkSync(lock);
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

export function applyRecordMigration(
  repoRoot: string,
  plan: RecordMigration,
  projectId?: string,
): void {
  preflightRecordMigration(repoRoot, plan, projectId);
  for (const move of plan.moves) {
    mkdirSync(dirname(join(repoRoot, move.to)), { recursive: true });
    git(repoRoot, ["mv", "--", move.from, move.to]);
  }
  for (const update of plan.updates) writeFileSync(join(repoRoot, update.path), update.content);
  // Stage rewritten references too, so no file stays modified only in the worktree (RM/AM/MM).
  if (plan.updates.length)
    git(repoRoot, ["add", "--", ...plan.updates.map(({ path }) => `:(literal)${path}`)]);
}

export function migrationMain(args = process.argv.slice(2)): void {
  new Command()
    .name("node node_modules/specdojo/dist/migrations/migrate-run-records.js")
    .description(
      "Move legacy exec/plans, results and evidence into execution/runs using git mv (stages moves and rewritten references; does not commit)",
    )
    .option(
      "--project <id>",
      "Project in .specdojo/specdojo.config.json (default: current project)",
    )
    .option(
      "--dry-run",
      "List moves, reference updates and unresolved records without moving files",
      false,
    )
    .action((opts: { project?: string; dryRun: boolean }) => {
      try {
        const root = specdojoRootDir();
        // Read project paths without loading .env or starting the ordinary CLI.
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
        if (rel === ".." || rel.startsWith(`..${sep}`))
          throw new Error("Execution path outside repository");
        const plan = planRecordMigration(root, execution, projectId);
        process.stdout.write(
          `${JSON.stringify({ ...plan, updates: plan.updates.map(({ path }) => path) }, null, 2)}\n`,
        );
        if (opts.dryRun) preflightRecordMigration(root, plan, projectId);
        else applyRecordMigration(root, plan, projectId);
      } catch (error) {
        process.stderr.write(
          `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve migration precondition; ref=${opts.project ?? "current project"}\n`,
        );
        process.exitCode = 1;
      }
    })
    .parse(args, { from: "user" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  migrationMain();

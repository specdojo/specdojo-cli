import { randomUUID } from "node:crypto";
import { constants, existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import { gitEnvironment } from "../shared/git.js";
import { npmExecutable } from "../shared/platform-spawn.js";
import { runWorktreeProcess } from "./worktree-process.js";

// PJR-D209: 本体の作業ツリーで npm link などの symlink・junction になっている依存は、
// lock に残らないため worktree の `npm ci` では公開版に戻る。runner 本体（link 先）と worktree の
// 中の CLI の版が混ざらないよう、`npm ci` の後に link 先の公開されるファイル一式を実体として写す。
// worktree に link を張らないのは、Windows で worktree を消し損ねたときに junction をたどって
// link 先の作業ツリーを消す恐れを無くすためである。

/** Dependency that is a symlink or junction in the main working tree's `node_modules`. */
export type LinkedDependency = {
  /** Package name, including the scope (`@scope/name`). */
  name: string;
  /** Real path of the link target in the main working tree. */
  source: string;
};

/** Files `npm pack` would publish from `packageDir`, relative to it with `/` separators. */
export type PackFileLister = (packageDir: string) => Promise<string[]>;

/** Copy one file with the given `fs.constants.COPYFILE_*` mode. */
export type CopyFileFn = (source: string, destination: string, mode: number) => Promise<void>;

export type InheritLinkedDependenciesOptions = {
  /** Main working tree whose links are inherited. Same as the worktree means nothing to do. */
  sourceRoot: string;
  listPackFiles?: PackFileLister;
  copyFile?: CopyFileFn;
  log?: (line: string) => void;
};

function isSymbolicLink(target: string): boolean {
  try {
    return lstatSync(target).isSymbolicLink();
  } catch {
    return false;
  }
}

function isDirectory(target: string): boolean {
  try {
    return lstatSync(target).isDirectory();
  } catch {
    return false;
  }
}

function packageNames(nodeModules: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(nodeModules);
  } catch {
    return [];
  }
  const names: string[] = [];
  for (const entry of entries.sort()) {
    if (entry.startsWith(".")) continue;
    const path = join(nodeModules, entry);
    if (entry.startsWith("@") && !isSymbolicLink(path) && isDirectory(path)) {
      for (const scoped of readdirSync(path).sort()) {
        if (!scoped.startsWith(".")) names.push(`${entry}/${scoped}`);
      }
      continue;
    }
    names.push(entry);
  }
  return names;
}

/**
 * Links in `<sourcePackageDir>/node_modules` to inherit into `<worktreePackageDir>/node_modules`.
 * A dependency that `npm ci` itself installed as a link (npm workspaces, recorded in the lock) is
 * left alone, and so is a broken link.
 */
export function findLinkedDependencies(
  sourcePackageDir: string,
  worktreePackageDir: string,
): LinkedDependency[] {
  const sourceModules = join(sourcePackageDir, "node_modules");
  const result: LinkedDependency[] = [];
  for (const name of packageNames(sourceModules)) {
    const link = join(sourceModules, name);
    if (!isSymbolicLink(link)) continue;
    if (isSymbolicLink(join(worktreePackageDir, "node_modules", name))) continue;
    let source: string;
    try {
      source = realpathSync(link);
    } catch {
      continue;
    }
    if (!existsSync(join(source, "package.json"))) continue;
    result.push({ name, source });
  }
  return result;
}

function readDependencyNames(packageDir: string): { dependencies: string[]; bundled: string[] } {
  const parsed: unknown = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
  const record =
    typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const keys = (value: unknown): string[] =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? Object.keys(value) : [];
  const bundledValue = record.bundleDependencies ?? record.bundledDependencies;
  const bundled = Array.isArray(bundledValue)
    ? bundledValue.filter((item): item is string => typeof item === "string")
    : bundledValue === true
      ? keys(record.dependencies)
      : [];
  return { dependencies: keys(record.dependencies), bundled };
}

/**
 * `dependencies` of the linked package that the worktree does not provide: neither the nested
 * `node_modules` of the copy `npm ci` installed nor the package directory's `node_modules`.
 */
export function missingLinkedDependencies(
  worktreePackageDir: string,
  dependency: LinkedDependency,
): string[] {
  const { dependencies, bundled } = readDependencyNames(dependency.source);
  const installed = join(worktreePackageDir, "node_modules", dependency.name);
  return dependencies.filter(
    (name) =>
      !bundled.includes(name) &&
      !existsSync(join(installed, "node_modules", name)) &&
      !existsSync(join(worktreePackageDir, "node_modules", name)),
  );
}

export function formatMissingLinkedDependencies(
  packageLabel: string,
  dependency: LinkedDependency,
  missing: readonly string[],
): string {
  return (
    `Cannot inherit linked dependency ${dependency.name} into ${packageLabel}: ` +
    `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} required by the dependencies ` +
    `of the linked package but not installed by npm ci. Update package-lock.json to a published ` +
    `version of ${dependency.name} that brings ${missing.length === 1 ? "it" : "them"}, add ` +
    `${missing.length === 1 ? "it" : "them"} to the dependencies of ${packageLabel} in the main ` +
    `working tree, or set run.inherit_linked_dependencies to false.`
  );
}

function npmPackFiles(stdout: string, packageDir: string): string[] {
  const parsed: unknown = JSON.parse(stdout);
  const entry = Array.isArray(parsed) ? (parsed[0] as unknown) : undefined;
  const files =
    typeof entry === "object" && entry !== null ? (entry as { files?: unknown }).files : undefined;
  if (!Array.isArray(files)) {
    throw new Error(`npm pack --dry-run --json returned no file list in ${packageDir}`);
  }
  return files.flatMap((file: unknown) => {
    const path =
      typeof file === "object" && file !== null ? (file as { path?: unknown }).path : undefined;
    return typeof path === "string" ? [path] : [];
  });
}

// npm の pack と同じ規則（package.json の files・.npmignore・常に含める README など）で、公開される
// ファイルを決める。prepack などの script は流さない（build は link 先の作業ツリーの責務）。
export const listNpmPackFiles: PackFileLister = async (packageDir) => {
  const result = await runWorktreeProcess(
    npmExecutable(),
    ["pack", "--dry-run", "--json", "--ignore-scripts"],
    {
      cwd: packageDir,
      env: { ...gitEnvironment(), CI: "true", LEFTHOOK: "0" },
      stdio: "pipe",
    },
    "npm-pack-dry-run",
  );
  if (result.error) {
    throw new Error(`npm pack could not start in ${packageDir}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `npm pack --dry-run failed in ${packageDir} (exit ${result.status ?? "unknown"}): ` +
        result.stderr.trim(),
    );
  }
  return npmPackFiles(result.stdout, packageDir);
};

const defaultCopyFile: CopyFileFn = (source, destination, mode) =>
  copyFile(source, destination, mode);

function packEntryPath(root: string, entry: string): string {
  const normalized = normalize(entry.replaceAll("\\", "/"));
  const target = resolve(root, normalized);
  const rel = relative(root, target);
  if (isAbsolute(entry) || rel === "" || rel === ".." || rel.startsWith(`..${sep}`)) {
    throw new Error(`npm pack listed a path outside the package: ${entry}`);
  }
  return target;
}

export type CopyMode = "clone" | "copy";

/**
 * Copy `files` (relative to `sourceDir`) into `destinationDir`. The first attempt forces a
 * copy-on-write clone; where the file system cannot clone, the rest are plain copies.
 */
export async function copyPackageFiles(
  sourceDir: string,
  destinationDir: string,
  files: readonly string[],
  copy: CopyFileFn = defaultCopyFile,
): Promise<CopyMode> {
  let mode: CopyMode = "clone";
  for (const file of files) {
    const source = packEntryPath(sourceDir, file);
    const destination = packEntryPath(destinationDir, file);
    await mkdir(dirname(destination), { recursive: true });
    if (mode === "clone") {
      try {
        await copy(source, destination, constants.COPYFILE_FICLONE_FORCE);
        continue;
      } catch {
        mode = "copy";
      }
    }
    await copy(source, destination, 0);
  }
  return mode;
}

async function replaceWithCopy(
  worktreePackageDir: string,
  dependency: LinkedDependency,
  files: readonly string[],
  copy: CopyFileFn,
): Promise<CopyMode> {
  const modules = join(worktreePackageDir, "node_modules");
  const destination = join(modules, dependency.name);
  // npm ci が入れた公開版の下の node_modules（版の衝突で入れ子になった依存）は残して戻す。
  const nested = join(destination, "node_modules");
  const keptNested = isDirectory(nested)
    ? join(modules, `.specdojo-linked-${randomUUID()}`)
    : undefined;
  if (keptNested) await rename(nested, keptNested);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  try {
    return await copyPackageFiles(dependency.source, destination, files, copy);
  } finally {
    if (keptNested) await rename(keptNested, nested);
  }
}

/**
 * Inherit the links of the main working tree into a worktree package directory after `npm ci`.
 * Every link is checked before any is replaced, so a missing dependency stops the preparation
 * without changing the installed tree. Returns the inherited dependency names.
 */
export async function inheritLinkedDependencies(
  worktreeRoot: string,
  worktreePackageDir: string,
  options: InheritLinkedDependenciesOptions,
): Promise<string[]> {
  const sourceRoot = resolve(options.sourceRoot);
  if (sourceRoot === resolve(worktreeRoot)) return [];
  const packageRel = relative(worktreeRoot, worktreePackageDir);
  const sourcePackageDir = resolve(sourceRoot, packageRel);
  const label = packageRel.split(sep).join("/") || ".";
  const links = findLinkedDependencies(sourcePackageDir, worktreePackageDir);
  if (links.length === 0) return [];
  for (const dependency of links) {
    const missing = missingLinkedDependencies(worktreePackageDir, dependency);
    if (missing.length > 0) {
      throw new Error(formatMissingLinkedDependencies(label, dependency, missing));
    }
  }
  const log = options.log ?? ((line: string) => process.stdout.write(`${line}\n`));
  const list = options.listPackFiles ?? listNpmPackFiles;
  const copy = options.copyFile ?? defaultCopyFile;
  for (const dependency of links) {
    const started = performance.now();
    const files = await list(dependency.source);
    const mode = await replaceWithCopy(worktreePackageDir, dependency, files, copy);
    log(
      `Inherited linked dependency: ${dependency.name} in ${label} ` +
        `(${files.length} files, ${mode}, ${Math.round(performance.now() - started)} ms, ` +
        `from ${dependency.source})`,
    );
  }
  return links.map((dependency) => dependency.name);
}

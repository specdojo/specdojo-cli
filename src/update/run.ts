import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DISTRIBUTED_FILES_PATH,
  readDistributedFiles,
  recordDistributedFiles,
  recordMatchingDistributedFiles,
} from "../shared/distributed-files.js";
import { directoryLinkType } from "../shared/platform-spawn.js";
import {
  buildInstallCommands,
  COMPANION_PACKAGES,
  detectPackageManager,
  findDeclaredDependency,
  formatCommand,
  type InstallCommand,
  type InstallTarget,
  SPECDOJO_PACKAGE,
} from "./package-manager.js";
import { collectGeneratedDriftCandidates, type SkippedGenerated } from "./generated-drift.js";
import {
  applyDriftCandidate,
  changelogTermsForPath,
  collectDriftCandidates,
  detectProvidersInUse,
  type DriftCandidate,
  snapshotScaffoldSources,
  unifiedDiff,
} from "./scaffold-drift.js";
import {
  type ChangelogSection,
  changelogLinesMentioning,
  changelogSectionsBetween,
  compareVersions,
  CONFIG_CHANGELOG_TERMS,
} from "./version.js";

// specdojo update の手順（版の比較・CHANGELOG・更新・配ったファイルの確かめ）をまとめる。
// npm への問い合わせ、パッケージの取り出し、package manager の実行、対話は deps で差し替える。

export interface UpdateOptions {
  repoRoot: string;
  /** --to の値。省くと npm の latest。 */
  to?: string;
  dryRun: boolean;
  /** --no-interactive のとき false。 */
  interactive: boolean;
  /** --to の相対パスの基準。省くと repoRoot。 */
  cwd?: string;
  /** --files-only。版を上げず、npm にも問い合わせず、入っている版で配ったファイルだけを確かめる。 */
  filesOnly?: boolean;
  /** --apply-unmodified。配ったまま手を加えていない写し（`stale`）は聞かずに更新する。 */
  applyUnmodified?: boolean;
}

/** 古い版のうちに済ませる移行が当てはまり、新しい版を入れる前に止まったこと（PJR-YZEV）。 */
export class UpdateStoppedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpdateStoppedError";
  }
}

export interface PackageSource {
  name: string;
  version: string;
  tarballPath?: string;
}

export interface UpdateDeps {
  write(text: string): void;
  /** npm の `<name>@<spec>` が指す版を返す。 */
  resolveRegistryVersion(name: string, spec: string): Promise<string>;
  readTarballVersion(tarballPath: string): Promise<string>;
  /** パッケージを destinationDir の下へ取り出し、パッケージのルートを返す。 */
  materializePackage(source: PackageSource, destinationDir: string): Promise<string>;
  /** コマンドを実行して終了コードを返す。 */
  runCommand(command: InstallCommand, cwd: string): Promise<number>;
  ask(question: string): Promise<string>;
  /** stdin が TTY かどうか。 */
  isInteractiveTerminal: boolean;
  /**
   * 上げた先の版（packageRoot・version）の移行のお知らせのうち、利用リポジトリの project に
   * 当てはまるものの一覧を返す。無ければ空文字。省くと示さない（PJR-XDAY）。
   */
  reportNotices?(packageRoot: string, version: string): string;
  /**
   * 上げる先の版（packageRoot・targetVersion）の移行のお知らせのうち、今の版のうちに済ませる
   * もの（`before_update`）で利用リポジトリに当てはまるものの手順を返す。無ければ空文字。
   * 空でなければ、新しい版を入れる前に止まる（PJR-YZEV）。
   */
  checkBeforeUpdate?(packageRoot: string, currentVersion: string, targetVersion: string): string;
}

export interface UpdateOutcome {
  currentVersion: string;
  targetVersion: string;
  updated: boolean;
  commands: InstallCommand[];
  candidates: DriftCandidate[];
  skipped: SkippedGenerated[];
  applied: string[];
  changedFiles: string[];
  /** 配った写しの記録（`.specdojo/distributed-files.json`）を書いたか。 */
  recorded: boolean;
}

const MAX_DIFF_LINES = 200;

/** 設定から生成して配るファイルを、まとめて上書きするコマンド。 */
const GENERATED_COMMANDS: Readonly<Record<string, string>> = {
  lefthook: "config scaffold --lefthook --force",
  "github-actions": "config scaffold --github-actions --force",
  devcontainer:
    "devcontainer scaffold --force (add the same --preset, --provider and --editor options)",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJson(filePath: string): Promise<unknown> {
  return JSON.parse(await readFile(filePath, "utf8")) as unknown;
}

async function installedVersion(repoRoot: string, name: string): Promise<string | undefined> {
  const manifest = path.join(repoRoot, "node_modules", ...name.split("/"), "package.json");
  if (!existsSync(manifest)) return undefined;
  const parsed = await readJson(manifest);
  return isRecord(parsed) && typeof parsed.version === "string" ? parsed.version : undefined;
}

function installedRoot(repoRoot: string, name: string): string {
  return path.join(repoRoot, "node_modules", ...name.split("/"));
}

interface ResolvedTarget {
  version: string;
  tarballPath?: string;
  label: string;
}

async function resolveTarget(options: UpdateOptions, deps: UpdateDeps): Promise<ResolvedTarget> {
  const spec = options.to?.trim() || "latest";
  const candidatePath = path.resolve(options.cwd ?? options.repoRoot, spec);
  if (options.to && existsSync(candidatePath)) {
    const version = await deps.readTarballVersion(candidatePath);
    return { version, tarballPath: candidatePath, label: `tarball ${candidatePath}` };
  }
  const version = await deps.resolveRegistryVersion(SPECDOJO_PACKAGE, spec);
  return { version, label: `npm ${SPECDOJO_PACKAGE}@${spec}` };
}

function writeChangelog(deps: UpdateDeps, sections: readonly ChangelogSection[]): void {
  if (sections.length === 0) {
    deps.write("No CHANGELOG sections between the two versions.\n\n");
    return;
  }
  deps.write("CHANGELOG (oldest first):\n\n");
  for (const section of sections) deps.write(`${section.body}\n\n`);
}

function writeConfigNotes(deps: UpdateDeps, sections: readonly ChangelogSection[]): boolean {
  const lines = changelogLinesMentioning(sections, CONFIG_CHANGELOG_TERMS);
  if (lines.length === 0) return false;
  deps.write(
    "Settings to review by hand (specdojo update does not rewrite configuration files):\n",
  );
  for (const line of lines) deps.write(`  [${line.version}] ${line.text}\n`);
  deps.write("\n");
  return true;
}

async function companionTargets(
  repoRoot: string,
  packageJson: unknown,
  deps: UpdateDeps,
): Promise<InstallTarget[]> {
  const targets: InstallTarget[] = [];
  for (const name of COMPANION_PACKAGES) {
    const dependency = findDeclaredDependency(packageJson, name);
    if (!dependency) continue;
    let latest: string;
    try {
      latest = await deps.resolveRegistryVersion(name, "latest");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      deps.write(`WARN: skipped ${name}; cannot resolve the latest version: ${message}\n`);
      continue;
    }
    const current = await installedVersion(repoRoot, name);
    if (current && compareVersions(latest, current) <= 0) {
      deps.write(`${name}: ${current} is up to date.\n`);
      continue;
    }
    deps.write(`${name}: ${current ?? "(not installed)"} -> ${latest}\n`);
    targets.push({ dependency, version: latest });
  }
  return targets;
}

function originLabel(candidate: DriftCandidate): string {
  if (candidate.kind === "missing") {
    return candidate.origin === "new-file" ? "new in this version" : "not in this repository";
  }
  switch (candidate.origin) {
    case "stale":
      return "unchanged since it was distributed";
    case "modified":
      return "edited locally; applying overwrites your edits";
    default:
      return "differs from the distributed file";
  }
}

function candidateDiff(candidate: DriftCandidate): string {
  const diff = unifiedDiff(candidate.currentContent ?? "", candidate.nextContent, {
    before:
      candidate.currentContent === undefined ? "/dev/null" : candidate.entry.destinationRelPath,
    after: `${candidate.entry.destinationRelPath} (new version)`,
  });
  const lines = diff.split("\n");
  if (lines.length <= MAX_DIFF_LINES) return diff;
  return `${lines.slice(0, MAX_DIFF_LINES).join("\n")}\n... (${lines.length - MAX_DIFF_LINES} more lines)\n`;
}

function writeCandidateDetail(
  deps: UpdateDeps,
  candidate: DriftCandidate,
  sections: readonly ChangelogSection[],
): void {
  deps.write(
    `\n== ${candidate.entry.destinationRelPath} (${candidate.provider}; ${originLabel(candidate)})\n`,
  );
  deps.write(candidateDiff(candidate));
  const related = changelogLinesMentioning(
    sections,
    changelogTermsForPath(candidate.entry.destinationRelPath),
  );
  if (related.length > 0) {
    deps.write("Related CHANGELOG lines:\n");
    for (const line of related) deps.write(`  [${line.version}] ${line.text}\n`);
  }
}

function writeCandidateList(deps: UpdateDeps, candidates: readonly DriftCandidate[]): void {
  deps.write("Distributed files that differ from the new version (nothing was rewritten):\n");
  for (const candidate of candidates) {
    deps.write(
      `  - ${candidate.entry.destinationRelPath} (${candidate.provider}; ${originLabel(candidate)})\n`,
    );
  }
  const groups = [...new Set(candidates.map((candidate) => candidate.provider))].sort();
  deps.write("To update them:\n");
  deps.write("  - Run specdojo update in a terminal to review each file and choose.\n");
  if (candidates.some((candidate) => candidate.origin === "stale")) {
    deps.write(
      "  - Or update only the unchanged copies without asking: npx specdojo update --files-only --apply-unmodified\n",
    );
  }
  for (const group of groups) {
    const command = GENERATED_COMMANDS[group] ?? `config scaffold --provider ${group} --force`;
    deps.write(
      `  - Or overwrite all files of ${group}: npx specdojo ${command} (this also overwrites local edits)\n`,
    );
  }
}

function writeSkipped(deps: UpdateDeps, skipped: readonly SkippedGenerated[]): void {
  if (skipped.length === 0) return;
  deps.write("Distributed files that were not compared (review them by hand):\n");
  for (const item of skipped) {
    deps.write(`  - ${item.path} (${item.group}): ${item.reason}\n`);
  }
}

/** 当てはまるお知らせを示し、示したかを返す。 */
function writeNotices(deps: UpdateDeps, packageRoot: string, version: string): boolean {
  if (!deps.reportNotices) return false;
  try {
    const report = deps.reportNotices(packageRoot, version);
    if (!report) return false;
    deps.write(`\n${report}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    deps.write(`WARN: cannot evaluate migration notices: ${message}\n`);
    return false;
  }
}

/**
 * 今の版のうちに済ませる移行が当てはまれば、手順と戻し方を示して止まる（PJR-YZEV）。
 * 何も入れていない段で止めるため、戻すのは別の手段で新しい版を入れてしまったときだけ。
 */
function stopBeforeInstallIfNeeded(
  options: UpdateOptions,
  deps: UpdateDeps,
  args: {
    nextRoot: string;
    currentVersion: string;
    targetVersion: string;
    rollback: InstallCommand[];
  },
): void {
  if (!deps.checkBeforeUpdate) return;
  let report: string;
  try {
    report = deps.checkBeforeUpdate(args.nextRoot, args.currentVersion, args.targetVersion);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UpdateStoppedError(
      `Cannot evaluate the migrations to finish before installing ${args.targetVersion}: ${message}`,
    );
  }
  if (!report) return;
  deps.write(`\n${report}\n`);
  deps.write(
    `${options.dryRun ? "[dry-run] " : ""}Stopped before installing ${args.targetVersion}; nothing was installed and specdojo stays at ${args.currentVersion}.\n`,
  );
  deps.write(
    "Finish the steps above with the installed version, then run npx specdojo update again (it continues once the notices no longer apply).\n",
  );
  if (args.rollback.length > 0) {
    deps.write(
      `If you already installed ${args.targetVersion} another way, go back first: ${args.rollback.map(formatCommand).join(" && ")}\n`,
    );
  }
  throw new UpdateStoppedError(
    `specdojo update stopped before installing ${args.targetVersion}: migrations must be finished with ${args.currentVersion} first.`,
  );
}

type Choice = "apply" | "skip" | "all";

async function askChoice(deps: UpdateDeps): Promise<Choice> {
  for (;;) {
    const answer = (
      await deps.ask("Apply this change? [y] apply / [n] skip / [a] apply all remaining: ")
    )
      .trim()
      .toLowerCase();
    if (answer === "y" || answer === "yes" || answer === "apply") return "apply";
    if (answer === "" || answer === "n" || answer === "no" || answer === "s" || answer === "skip") {
      return "skip";
    }
    if (answer === "a" || answer === "all") return "all";
    deps.write("Answer y, n, or a.\n");
  }
}

/** 配ったまま手を加えていない写しを聞かずに更新する（--apply-unmodified）。 */
async function applyUnmodifiedCandidates(
  deps: UpdateDeps,
  candidates: readonly DriftCandidate[],
  dryRun: boolean,
): Promise<string[]> {
  const applied: string[] = [];
  for (const candidate of candidates) {
    if (candidate.origin !== "stale") continue;
    if (dryRun) {
      deps.write(
        `[dry-run] would apply (unchanged since distributed): ${candidate.entry.destinationRelPath}\n`,
      );
      continue;
    }
    await applyDriftCandidate(candidate);
    applied.push(candidate.entry.destinationRelPath);
    deps.write(`Applied (unchanged since distributed): ${candidate.entry.destinationRelPath}\n`);
  }
  return applied;
}

async function reviewCandidatesInteractively(
  deps: UpdateDeps,
  candidates: readonly DriftCandidate[],
  sections: readonly ChangelogSection[],
): Promise<string[]> {
  const applied: string[] = [];
  let applyAll = false;
  for (const candidate of candidates) {
    writeCandidateDetail(deps, candidate, sections);
    const choice = applyAll ? "apply" : await askChoice(deps);
    if (choice === "all") applyAll = true;
    if (choice === "skip") {
      deps.write(`Skipped: ${candidate.entry.destinationRelPath}\n`);
      continue;
    }
    await applyDriftCandidate(candidate);
    applied.push(candidate.entry.destinationRelPath);
    deps.write(`Applied: ${candidate.entry.destinationRelPath}\n`);
  }
  return applied;
}

async function runInstall(
  options: UpdateOptions,
  deps: UpdateDeps,
  commands: readonly InstallCommand[],
): Promise<void> {
  for (const command of commands) {
    if (options.dryRun) {
      deps.write(`[dry-run] would run: ${formatCommand(command)}\n`);
      continue;
    }
    deps.write(`Running: ${formatCommand(command)}\n`);
    const exitCode = await deps.runCommand(command, options.repoRoot);
    if (exitCode !== 0) {
      throw new Error(
        `Update command failed with exit code ${exitCode}: ${formatCommand(command)}`,
      );
    }
  }
}

function writeSummary(deps: UpdateDeps, dryRun: boolean, changedFiles: readonly string[]): void {
  if (dryRun) {
    deps.write("\n[dry-run] No files were changed.\n");
    return;
  }
  if (changedFiles.length === 0) {
    deps.write("\nNo files were changed.\n");
    return;
  }
  deps.write("\nChanged files:\n");
  for (const file of changedFiles) deps.write(`  - ${file}\n`);
  deps.write(
    "Review the changes and commit them yourself (specdojo update does not run git commit or git push).\n",
  );
}

interface NextStepFacts {
  dryRun: boolean;
  updated: boolean;
  targetVersion: string;
  noticesShown: boolean;
  configNotesShown: boolean;
  candidates: readonly DriftCandidate[];
  applied: readonly string[];
  skipped: readonly SkippedGenerated[];
}

/** 更新の後にすべきことを、まとめて示す（PJR-YZEV）。 */
function writeNextSteps(deps: UpdateDeps, facts: NextStepFacts): void {
  const steps: string[] = [];
  const prefix = facts.dryRun ? "After running without --dry-run, " : "";
  if (facts.updated) {
    steps.push(
      `${prefix}restart the orchestrator and any running exec run, exec queue run, or routine processes so that they use specdojo ${facts.targetVersion}.`,
    );
  }
  if (facts.noticesShown) {
    steps.push(
      "File the migration notices listed above as todo items: run the notice apply command shown there with --dry-run, then without it.",
    );
  }
  if (facts.configNotesShown) {
    steps.push('Review the settings listed under "Settings to review by hand".');
  }
  const applied = new Set(facts.applied);
  const remaining = facts.candidates.filter(
    (candidate) => !applied.has(candidate.entry.destinationRelPath),
  );
  if (facts.candidates.length === 0) {
    steps.push(`Distributed files: all match specdojo ${facts.targetVersion}.`);
  } else {
    const unchanged = remaining.filter((candidate) => candidate.origin === "stale").length;
    const edited = remaining.filter((candidate) => candidate.origin === "modified").length;
    const unknown = remaining.length - unchanged - edited;
    steps.push(
      `Distributed files: ${applied.size} updated, ${remaining.length} left as they are (${unchanged} unchanged since distributed, ${edited} edited locally, ${unknown} new or of unknown origin). Review them later with: npx specdojo update --files-only`,
    );
  }
  if (facts.skipped.length > 0) {
    steps.push(`Compare ${facts.skipped.length} distributed file(s) by hand (listed above).`);
  }
  deps.write("\nNext steps:\n");
  steps.forEach((step, index) => deps.write(`  ${index + 1}. ${step}\n`));
}

/** specdojo update の本体。 */
export async function runUpdate(options: UpdateOptions, deps: UpdateDeps): Promise<UpdateOutcome> {
  const packageJsonPath = path.join(options.repoRoot, "package.json");
  if (!existsSync(packageJsonPath)) {
    throw new Error(`package.json not found: ${packageJsonPath}`);
  }
  const packageJson = await readJson(packageJsonPath);
  const dependency = findDeclaredDependency(packageJson, SPECDOJO_PACKAGE);
  if (!dependency) {
    throw new Error(`${SPECDOJO_PACKAGE} is not declared in ${packageJsonPath}`);
  }
  const currentVersion = await installedVersion(options.repoRoot, SPECDOJO_PACKAGE);
  if (!currentVersion) {
    throw new Error(
      `${SPECDOJO_PACKAGE} is not installed under ${path.join(options.repoRoot, "node_modules")}. Install dependencies first.`,
    );
  }

  if (options.filesOnly && options.to) {
    throw new Error("--files-only cannot be combined with --to");
  }
  const target: ResolvedTarget = options.filesOnly
    ? { version: currentVersion, label: "installed; --files-only" }
    : await resolveTarget(options, deps);
  deps.write(`specdojo: ${currentVersion} (installed) -> ${target.version} (${target.label})\n`);
  const comparison = compareVersions(target.version, currentVersion);
  const updated = comparison > 0;
  const currentRoot = installedRoot(options.repoRoot, SPECDOJO_PACKAGE);

  const temporaryDir = updated ? await mkdtemp(path.join(tmpdir(), "specdojo-update-")) : "";
  try {
    let nextRoot = currentRoot;
    let sections: ChangelogSection[] = [];
    let commands: InstallCommand[] = [];
    let previousSources: Map<string, string> | undefined;
    let configNotesShown = false;
    if (!updated) {
      deps.write(
        options.filesOnly
          ? "Checking the distributed files without changing the version.\n\n"
          : comparison === 0
            ? "Already at the target version; skipping the version update.\n\n"
            : "The target version is older than the installed one; skipping the version update.\n\n",
      );
    } else {
      // 更新の前に新しい版のパッケージを取り出し、その CHANGELOG と原本を使う。
      nextRoot = await deps.materializePackage(
        { name: SPECDOJO_PACKAGE, version: target.version, tarballPath: target.tarballPath },
        temporaryDir,
      );
      // 新しい版の dist が依存を引けるよう、利用リポジトリの node_modules を一時の置き場から見えるようにする。
      const repoModules = path.join(options.repoRoot, "node_modules");
      if (existsSync(repoModules)) {
        await symlink(
          repoModules,
          path.join(temporaryDir, "node_modules"),
          directoryLinkType(),
        ).catch(() => undefined);
      }
      const changelogPath = path.join(nextRoot, "CHANGELOG.md");
      if (existsSync(changelogPath)) {
        sections = changelogSectionsBetween(
          await readFile(changelogPath, "utf8"),
          currentVersion,
          target.version,
        );
        deps.write("\n");
        writeChangelog(deps, sections);
      } else {
        deps.write("WARN: CHANGELOG.md is not in the new package.\n\n");
      }
      configNotesShown = writeConfigNotes(deps, sections);
      // 新しい版を入れる前に、今の版のうちに済ませる移行が当てはまらないかを確かめる（PJR-YZEV）。
      stopBeforeInstallIfNeeded(options, deps, {
        nextRoot,
        currentVersion,
        targetVersion: target.version,
        rollback: buildInstallCommands(detectPackageManager(options.repoRoot).manager, [
          { dependency, version: currentVersion },
        ]),
      });
    }

    const providers = await detectProvidersInUse({
      packageRoot: nextRoot,
      repoRoot: options.repoRoot,
    });
    const manager = detectPackageManager(options.repoRoot);
    const record = readDistributedFiles(options.repoRoot);
    // 比べたファイルの新しい版の中身。終わりに、同じ中身の写しを記録する。
    const distributed = new Map<string, string>();
    // 更新で今の版の dist が置き換わるため、今の版の描画は更新の前に済ませる。
    const generated = await collectGeneratedDriftCandidates({
      repoRoot: options.repoRoot,
      nextRoot,
      previousRoot: updated ? currentRoot : undefined,
      record,
      distributed,
    });
    if (updated) {
      previousSources = await snapshotScaffoldSources({
        packageRoot: currentRoot,
        repoRoot: options.repoRoot,
        providers,
      });
      const targets: InstallTarget[] = [
        { dependency, version: target.version, tarballPath: target.tarballPath },
        ...(await companionTargets(options.repoRoot, packageJson, deps)),
      ];
      commands = buildInstallCommands(manager.manager, targets);
      deps.write(
        `Package manager: ${manager.manager}${manager.lockfile ? ` (${manager.lockfile})` : " (no lockfile; default)"}\n`,
      );
      if (target.tarballPath) {
        deps.write(
          "NOTE: installing from a tarball records its path in package.json instead of a version range.\n",
        );
      }
      await runInstall(options, deps, commands);
    }

    deps.write(
      `\nChecking distributed files for: ${providers.length > 0 ? providers.join(", ") : "(no provider files found)"}\n`,
    );
    const providerCandidates = await collectDriftCandidates({
      packageRoot: nextRoot,
      repoRoot: options.repoRoot,
      providers,
      previousSources,
      record,
      distributed,
    });
    const candidates = [...providerCandidates, ...generated.candidates];
    const skipped = generated.skipped;
    let applied: string[] = [];
    if (candidates.length === 0) {
      deps.write("Distributed files match the new version.\n");
    } else {
      if (options.applyUnmodified) {
        applied = await applyUnmodifiedCandidates(deps, candidates, options.dryRun);
      }
      const rest = candidates.filter(
        (candidate) => !applied.includes(candidate.entry.destinationRelPath),
      );
      const listOnly = options.dryRun || !options.interactive || !deps.isInteractiveTerminal;
      if (rest.length > 0 && listOnly) writeCandidateList(deps, rest);
      if (rest.length > 0 && !listOnly) {
        applied.push(...(await reviewCandidatesInteractively(deps, rest, sections)));
      }
    }

    writeSkipped(deps, skipped);
    const noticesShown = writeNotices(deps, nextRoot, updated ? target.version : currentVersion);

    // 配った写しの記録を更新する（PJR-YZEV）。新しい版と同じ中身の写しは上げる先の版で記録し、
    // 記録が無く今の版の原本のまま（stale）と分かった写しは今の版で記録する。
    let recorded = false;
    if (!options.dryRun) {
      const staleKept = candidates
        .filter(
          (candidate) =>
            candidate.origin === "stale" &&
            candidate.kind === "changed" &&
            !applied.includes(candidate.entry.destinationRelPath) &&
            !record.files[candidate.entry.destinationRelPath],
        )
        .map((candidate) => candidate.entry.destinationRelPath);
      recorded = await recordDistributedFiles(options.repoRoot, staleKept, currentVersion);
      recorded =
        (await recordMatchingDistributedFiles(
          options.repoRoot,
          [...distributed].map(([relPath, content]) => ({ relPath, content })),
          target.version,
        )) || recorded;
    }

    // lockfile の無いリポジトリでも、更新で lockfile ができることがあるため改めて調べる。
    const lockfileAfter = detectPackageManager(options.repoRoot).lockfile;
    const changedFiles = [
      ...(updated && !options.dryRun
        ? ["package.json", ...(lockfileAfter ? [lockfileAfter] : [])]
        : []),
      ...applied,
      ...(recorded ? [DISTRIBUTED_FILES_PATH] : []),
    ];
    writeSummary(deps, options.dryRun, changedFiles);
    writeNextSteps(deps, {
      dryRun: options.dryRun,
      updated,
      targetVersion: target.version,
      noticesShown,
      configNotesShown,
      candidates,
      applied,
      skipped,
    });
    return {
      currentVersion,
      targetVersion: target.version,
      updated: updated && !options.dryRun,
      commands,
      candidates,
      skipped,
      applied,
      changedFiles,
      recorded,
    };
  } finally {
    if (temporaryDir) await rm(temporaryDir, { recursive: true, force: true });
  }
}

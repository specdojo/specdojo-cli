import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  DISTRIBUTED_FILES_PATH,
  readDistributedFiles,
  retainDistributedFile,
  recordDistributedFiles,
  recordMatchingDistributedFiles,
} from "../shared/distributed-files.js";
import { isProviderUnselected } from "../shared/exec-settings-files.js";
import {
  findDeclaredDependency,
  SPECDOJO_PACKAGE,
  type InstallCommand,
} from "./package-manager.js";
import { collectGeneratedDriftCandidates, type SkippedGenerated } from "./generated-drift.js";
import {
  type AbsentFile,
  applyDriftCandidate,
  collectDriftCandidates,
  detectProvidersInUse,
  type DriftCandidate,
  isNewDistributedFile,
  unifiedDiff,
} from "./scaffold-drift.js";
// 配った写しの比較・適用・記録だけを本体に残す。版の更新は @specdojo/update が担う。
export interface UpdateOptions {
  repoRoot: string;
  to?: string;
  dryRun: boolean;
  interactive: boolean;
  filesOnly?: boolean;
  applyUnmodified?: boolean;
}

export interface UpdateDeps {
  write(text: string): void;
  ask(question: string): Promise<string>;
  isInteractiveTerminal: boolean;
  reportNotices?(packageRoot: string, version: string): string;
}

export interface UpdateOutcome {
  currentVersion: string;
  targetVersion: string;
  updated: boolean;
  commands: InstallCommand[];
  candidates: DriftCandidate[];
  /** 手元に無く、足さなかったファイル（利用者が消したもの・「置かない」と記録したもの）。 */
  absent: AbsentFile[];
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
  coordinator:
    "config scaffold --coordinator --provider <claude|codex> --force (once for each provider you use)",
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

function originLabel(candidate: DriftCandidate): string {
  if (candidate.reviewReason) return candidate.reviewReason;
  if (candidate.kind === "missing") {
    return candidate.origin === "new-file"
      ? "new distributed file; not yet in this repository"
      : "not in this repository";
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

function writeCandidateDetail(deps: UpdateDeps, candidate: DriftCandidate): void {
  deps.write(
    `\n== ${candidate.entry.destinationRelPath} (${candidate.provider}; ${originLabel(candidate)})\n`,
  );
  deps.write(candidateDiff(candidate));
}

/** 使っていない provider の写しを直すコマンドは、その provider を割り当てに加えない形で示す。 */
function scaffoldCommand(repoRoot: string, provider: string): string {
  const filesOnly = isProviderUnselected(repoRoot, provider) ? " --files-only" : "";
  return `config scaffold --provider ${provider}${filesOnly}`;
}

function writeCandidateList(
  deps: UpdateDeps,
  repoRoot: string,
  candidates: readonly DriftCandidate[],
): void {
  deps.write("Distributed files that differ from the installed version (nothing was rewritten):\n");
  for (const candidate of candidates) {
    deps.write(
      `  - ${candidate.entry.destinationRelPath} (${candidate.provider}; ${originLabel(candidate)})\n`,
    );
  }
  const groups = [...new Set(candidates.map((candidate) => candidate.provider))].sort();
  deps.write("To update them:\n");
  deps.write(
    "  - Run specdojo update --files-only in a terminal to review each file and choose.\n",
  );
  const stale = candidates.some((candidate) => candidate.origin === "stale");
  const added = candidates.some(isNewDistributedFile);
  if (stale || added) {
    const what = [
      stale ? "update only the unchanged copies" : "",
      added ? "add the new distributed files" : "",
    ]
      .filter(Boolean)
      .join(" and ");
    deps.write(
      `  - Or ${what} without asking: npx specdojo update --files-only --apply-unmodified\n`,
    );
  }
  for (const group of groups) {
    // host のスクリプトをまとめて上書きするコマンドは無い。上のファイルごとの確かめで足りる。
    if (group === "host") continue;
    const command = GENERATED_COMMANDS[group] ?? `${scaffoldCommand(repoRoot, group)} --force`;
    deps.write(
      `  - Or overwrite all files of ${group}: npx specdojo ${command} (this also overwrites local edits)\n`,
    );
  }
}

/** 足さなかった無いファイルを、理由と足し方とともに示す（PJR-932S）。 */
function writeAbsentList(deps: UpdateDeps, repoRoot: string, absent: readonly AbsentFile[]): void {
  if (absent.length === 0) return;
  deps.write("Distributed files that are absent and were not added:\n");
  for (const file of absent) {
    const label =
      file.cause === "removed"
        ? "removed from this repository after it was distributed"
        : `left absent by your recorded decision${file.reason ? `: ${file.reason}` : ""}`;
    deps.write(`  - ${file.destinationRelPath} (${file.provider}; ${label})\n`);
  }
  deps.write("To add them back:\n");
  const providers = [...new Set(absent.map((file) => file.provider))].sort();
  for (const provider of providers) {
    deps.write(
      `  - Add every absent file of ${provider} without overwriting existing files: npx specdojo ${scaffoldCommand(repoRoot, provider)}\n`,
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

type Choice = "apply" | "skip" | "all" | "retain";

async function askChoice(deps: UpdateDeps): Promise<Choice> {
  for (;;) {
    const answer = (
      await deps.ask(
        "Apply this change? [y] apply / [n] skip / [a] apply all remaining / [k] retain local or leave absent: ",
      )
    )
      .trim()
      .toLowerCase();
    if (answer === "y" || answer === "yes" || answer === "apply") return "apply";
    if (answer === "" || answer === "n" || answer === "no" || answer === "s" || answer === "skip") {
      return "skip";
    }
    if (answer === "k" || answer === "keep" || answer === "retain") return "retain";
    if (answer === "a" || answer === "all") return "all";
    deps.write("Answer y, n, a, or k.\n");
  }
}

async function applyUnmodifiedCandidates(
  deps: UpdateDeps,
  candidates: readonly DriftCandidate[],
  dryRun: boolean,
): Promise<string[]> {
  const applied: string[] = [];
  for (const candidate of candidates) {
    // 新しく配るファイルは、上書きする中身が無いため、手を加えていない写しと同じく聞かずに足す。
    const added = isNewDistributedFile(candidate);
    if (candidate.origin !== "stale" && !added) continue;
    const relPath = candidate.entry.destinationRelPath;
    if (dryRun) {
      deps.write(
        added
          ? `[dry-run] would add (new distributed file): ${relPath}\n`
          : `[dry-run] would apply (unchanged since distributed): ${relPath}\n`,
      );
      continue;
    }
    await applyDriftCandidate(candidate);
    applied.push(relPath);
    deps.write(
      added
        ? `Added (new distributed file): ${relPath}\n`
        : `Applied (unchanged since distributed): ${relPath}\n`,
    );
  }
  return applied;
}

async function reviewCandidatesInteractively(
  deps: UpdateDeps,
  candidates: readonly DriftCandidate[],
  repoRoot: string,
  version: string,
): Promise<{ applied: string[]; retained: string[]; recorded: boolean }> {
  const applied: string[] = [];
  const retained: string[] = [];
  let recorded = false;
  let applyAll = false;
  for (const candidate of candidates) {
    writeCandidateDetail(deps, candidate);
    const choice = applyAll ? "apply" : await askChoice(deps);
    if (choice === "all") applyAll = true;
    if (choice === "retain") {
      let reason = "";
      while (!reason) {
        reason = (
          await deps.ask("Reason for retaining the local file (or leaving it absent): ")
        ).trim();
        if (!reason) deps.write("A non-empty reason is required.\n");
      }
      const changed = await retainDistributedFile(
        repoRoot,
        candidate.entry.destinationRelPath,
        candidate.currentContent,
        candidate.stableContent ?? candidate.nextContent,
        version,
        reason,
      );
      recorded = changed || recorded;
      retained.push(candidate.entry.destinationRelPath);
      deps.write(`Retained: ${candidate.entry.destinationRelPath} (${reason})\n`);
      continue;
    }
    if (choice === "skip") {
      deps.write(`Skipped: ${candidate.entry.destinationRelPath}\n`);
      continue;
    }
    await applyDriftCandidate(candidate);
    applied.push(candidate.entry.destinationRelPath);
    deps.write(`Applied: ${candidate.entry.destinationRelPath}\n`);
  }
  return { applied, retained, recorded };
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
  targetVersion: string;
  noticesShown: boolean;
  candidates: readonly DriftCandidate[];
  applied: readonly string[];
  retained: readonly string[];
  skipped: readonly SkippedGenerated[];
}

/** 更新の後にすべきことを、まとめて示す（PJR-YZEV）。 */
function writeNextSteps(deps: UpdateDeps, facts: NextStepFacts): void {
  const steps: string[] = [];
  if (facts.noticesShown) {
    steps.push(
      "File the migration notices listed above as todo items: run the notice apply command shown there with --dry-run, then without it.",
    );
  }
  const applied = new Set(facts.applied);
  const remaining = facts.candidates.filter(
    (candidate) =>
      !applied.has(candidate.entry.destinationRelPath) &&
      !facts.retained.includes(candidate.entry.destinationRelPath),
  );
  if (facts.candidates.length === 0) {
    steps.push(`Distributed files: no review needed for specdojo ${facts.targetVersion}.`);
  } else {
    const unchanged = remaining.filter((candidate) => candidate.origin === "stale").length;
    const edited = remaining.filter((candidate) => candidate.origin === "modified").length;
    const added = remaining.filter(isNewDistributedFile).length;
    const unknown = remaining.length - unchanged - edited - added;
    steps.push(
      `Distributed files: ${applied.size} updated or added, ${facts.retained.length} retained, ${remaining.length} left as they are (${unchanged} unchanged since distributed, ${edited} edited locally, ${added} new and not yet added, ${unknown} of unknown origin). Review them later with: npx specdojo update --files-only`,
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
    throw new Error(
      `package.json not found: ${packageJsonPath}. The distributed files are checked in the directory of .specdojo/specdojo.config.json, ` +
        `so package.json with ${SPECDOJO_PACKAGE} and node_modules must be in that directory too. ` +
        "If they are in another directory, compare the distributed files by hand.",
    );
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

  if (options.to) {
    throw new Error("--files-only cannot be combined with --to");
  }
  const target = { version: currentVersion };
  const nextRoot = installedRoot(options.repoRoot, SPECDOJO_PACKAGE);
  deps.write(`specdojo: ${currentVersion} (installed; --files-only)\n`);
  deps.write("Checking the distributed files without changing the version.\n\n");
  const providers = await detectProvidersInUse({
    packageRoot: nextRoot,
    repoRoot: options.repoRoot,
  });
  const record = readDistributedFiles(options.repoRoot);
  // 比べたファイルの新しい版の中身。終わりに、同じ中身の写しを記録する。
  const distributed = new Map<string, string>();
  const generated = await collectGeneratedDriftCandidates({
    repoRoot: options.repoRoot,
    nextRoot,
    record,
    distributed,
  });

  deps.write(
    `\nChecking distributed files for: ${providers.length > 0 ? providers.join(", ") : "(no provider files found)"}\n`,
  );
  const absent: AbsentFile[] = [];
  const providerCandidates = await collectDriftCandidates({
    packageRoot: nextRoot,
    repoRoot: options.repoRoot,
    providers,
    record,
    distributed,
    absent,
  });
  const candidates = [...providerCandidates, ...generated.candidates];
  const skipped = generated.skipped;
  let applied: string[] = [];
  let retained: string[] = [];
  let retainedRecorded = false;
  if (candidates.length === 0) {
    deps.write("No distributed files need review against the installed version.\n");
  } else {
    if (options.applyUnmodified) {
      applied = await applyUnmodifiedCandidates(deps, candidates, options.dryRun);
    }
    const rest = candidates.filter(
      (candidate) => !applied.includes(candidate.entry.destinationRelPath),
    );
    const listOnly = options.dryRun || !options.interactive || !deps.isInteractiveTerminal;
    if (rest.length > 0 && listOnly) writeCandidateList(deps, options.repoRoot, rest);
    if (rest.length > 0 && !listOnly) {
      const reviewed = await reviewCandidatesInteractively(
        deps,
        rest,
        options.repoRoot,
        currentVersion,
      );
      applied.push(...reviewed.applied);
      retained = reviewed.retained;
      retainedRecorded = reviewed.recorded;
    }
  }

  writeAbsentList(deps, options.repoRoot, absent);
  writeSkipped(deps, skipped);
  const noticesShown = writeNotices(deps, nextRoot, currentVersion);

  // 入っている版と一致した写しの記録を更新する。
  const appliedRecorded =
    !options.dryRun && (await recordDistributedFiles(options.repoRoot, applied, currentVersion));
  const matchingRecorded =
    !options.dryRun &&
    (await recordMatchingDistributedFiles(
      options.repoRoot,
      [...distributed].map(([relPath, content]) => ({ relPath, content })),
      currentVersion,
    ));

  const recorded = retainedRecorded || appliedRecorded || matchingRecorded;
  const changedFiles = [...applied, ...(recorded ? [DISTRIBUTED_FILES_PATH] : [])];
  writeSummary(deps, options.dryRun, changedFiles);
  writeNextSteps(deps, {
    targetVersion: target.version,
    noticesShown,
    candidates,
    applied,
    retained,
    skipped,
  });
  return {
    currentVersion,
    targetVersion: target.version,
    updated: false,
    commands: [],
    candidates,
    absent,
    skipped,
    applied,
    changedFiles,
    recorded,
  };
}

// 更新の手順の本体（PJR-370Y）。
//
// 今の版と上げる先の版を比べ、上げる先のパッケージを一時の置き場に取り出して、その版のお知らせと
// CHANGELOG を読む。当てはまるお知らせの段から計画を作り、示して確認してから、
// 「入れる前の段 → 設定の書き換え → 新しい版を入れる → 入れた後の段 → 配った写しの確かめ」の順に流す。
// npm への問い合わせ、パッケージの取り出し、コマンドの実行、対話は deps で差し替える。

import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { applyConfigEdits, ConfigEditError, serializeConfig } from "./edit-config.js";
import {
  DISTRIBUTED_FILES_PATH,
  readDistributedFiles,
  serializeDistributedFiles,
} from "./distributed-files.js";
import { configProjects, CONFIG_PATH, loadNotices, readRawConfig } from "./notices.js";
import {
  buildInstallCommands,
  COMPANION_PACKAGES,
  detectPackageManager,
  findDeclaredDependency,
  formatCommand,
  SPECDOJO_PACKAGE,
} from "./package-manager.js";
import { buildPlan, describeStep, formatPlan } from "./plan.js";
import { changelogSectionsBetween, compareVersions } from "./version.js";

/** 終了コード。止まった（人の段・確認の無い計画）は 2、失敗は 1。 */
export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_STOPPED = 2;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {string} filePath @returns {unknown} */
function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

/** @param {string} repoRoot @param {string} name */
function installedRoot(repoRoot, name) {
  return path.join(repoRoot, "node_modules", ...name.split("/"));
}

/** @param {string} repoRoot @param {string} name @returns {string | undefined} */
export function installedVersion(repoRoot, name) {
  const manifest = path.join(installedRoot(repoRoot, name), "package.json");
  if (!existsSync(manifest)) return undefined;
  const parsed = readJson(manifest);
  return isRecord(parsed) && typeof parsed.version === "string" ? parsed.version : undefined;
}

/**
 * 入っている specdojo の bin のパス。
 * @param {string} repoRoot
 */
export function specdojoBinPath(repoRoot) {
  const root = installedRoot(repoRoot, SPECDOJO_PACKAGE);
  const parsed = readJson(path.join(root, "package.json"));
  const bin = isRecord(parsed) ? parsed.bin : undefined;
  const relative =
    typeof bin === "string" ? bin : isRecord(bin) ? bin[SPECDOJO_PACKAGE] : undefined;
  if (typeof relative !== "string") {
    throw new Error(`${SPECDOJO_PACKAGE}/package.json has no bin named ${SPECDOJO_PACKAGE}`);
  }
  return path.join(root, relative);
}

/**
 * 今いる場所から上へたどった、最も近い設定のパス。Git リポジトリの外へは出ない。
 * @param {string} startDir
 * @returns {string | undefined}
 */
function nearestConfigPath(startDir) {
  for (let dir = path.resolve(startDir); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, ...CONFIG_PATH.split("/"));
    if (existsSync(candidate)) return candidate;
    if (existsSync(path.join(dir, ".git")) || path.dirname(dir) === dir) return undefined;
  }
}

/**
 * お知らせと配った写しは、`package.json` と同じディレクトリの `.specdojo/` だけで確かめる。別の場所に
 * あるときは、確かめていないのに「当てはまるお知らせは無い」と読めるため、計画の前に知らせる。
 * @param {import("./run.d.ts").UpdateOptions} options
 * @param {import("./run.d.ts").UpdateDeps} deps
 */
function warnSplitLayout(options, deps) {
  const { repoRoot } = options;
  if (existsSync(path.join(repoRoot, ...CONFIG_PATH.split("/")))) return;
  const configPath = nearestConfigPath(options.cwd ?? repoRoot);
  deps.write(
    configPath
      ? `\nWARN: the settings are in ${configPath}, but package.json is in ${repoRoot}. This tool does not check the migration notices or the distributed files of ${path.dirname(path.dirname(configPath))}; read the CHANGELOG and check them by hand.\n`
      : `\nWARN: ${CONFIG_PATH} was not found in ${repoRoot}; the migration notices and the distributed files are not checked. If your specdojo settings are in another directory, read the CHANGELOG and check them by hand.\n`,
  );
}

/**
 * @param {import("./run.d.ts").UpdateOptions} options
 * @param {import("./run.d.ts").UpdateDeps} deps
 */
async function resolveTarget(options, deps) {
  const spec = options.to?.trim() || "latest";
  const candidatePath = path.resolve(options.cwd ?? options.repoRoot, spec);
  if (options.to && existsSync(candidatePath)) {
    const version = await deps.readTarballVersion(candidatePath);
    return { version, tarballPath: candidatePath, label: `tarball ${candidatePath}` };
  }
  const version = await deps.resolveRegistryVersion(SPECDOJO_PACKAGE, spec);
  return { version, tarballPath: undefined, label: `npm ${SPECDOJO_PACKAGE}@${spec}` };
}

/**
 * @param {string} repoRoot
 * @param {unknown} packageJson
 * @param {import("./run.d.ts").UpdateDeps} deps
 * @returns {Promise<import("./package-manager.d.ts").InstallTarget[]>}
 */
async function companionTargets(repoRoot, packageJson, deps) {
  /** @type {import("./package-manager.d.ts").InstallTarget[]} */
  const targets = [];
  for (const name of COMPANION_PACKAGES) {
    const dependency = findDeclaredDependency(packageJson, name);
    if (!dependency) continue;
    let latest;
    try {
      latest = await deps.resolveRegistryVersion(name, "latest");
    } catch (error) {
      deps.write(`WARN: skipped ${name}; cannot resolve the latest version: ${message(error)}\n`);
      continue;
    }
    const current = installedVersion(repoRoot, name);
    if (current && compareVersions(latest, current) <= 0) continue;
    targets.push({ dependency, version: latest });
  }
  return targets;
}

/** @param {unknown} error */
function message(error) {
  return error instanceof Error ? error.message : String(error);
}

/** @param {import("./run.d.ts").UpdateDeps} deps @param {string} question */
async function confirm(deps, question) {
  const answer = (await deps.ask(question)).trim().toLowerCase();
  return answer === "y" || answer === "yes";
}

/**
 * 止まったときに、流した段・残る段・流し直し方を示す。
 * @param {import("./run.d.ts").UpdateDeps} deps
 * @param {import("./plan.d.ts").PlanStep[]} remaining
 */
function writeRemaining(deps, remaining) {
  if (remaining.length === 0) return;
  deps.write("Steps not run yet:\n");
  for (const step of remaining) deps.write(`  - [${step.id}] ${describeStep(step)}\n`);
}

/**
 * @param {import("./run.d.ts").UpdateDeps} deps
 * @param {import("./plan.d.ts").PlanStep[]} completed
 */
function writeCompleted(deps, completed) {
  if (completed.length === 0) {
    deps.write("Steps run: none.\n");
    return;
  }
  deps.write("Steps run:\n");
  for (const step of completed) deps.write(`  - [${step.id}] ${describeStep(step)}\n`);
}

/**
 * 計画を示し、確認してから流す。終了コードと流した段を返す。
 * @param {import("./run.d.ts").UpdateOptions} options
 * @param {import("./run.d.ts").UpdateDeps} deps
 * @returns {Promise<import("./run.d.ts").UpdateOutcome>}
 */
export async function runUpdate(options, deps) {
  const repoRoot = options.repoRoot;
  const packageJsonPath = path.join(repoRoot, "package.json");
  if (!existsSync(packageJsonPath)) throw new Error(`package.json not found: ${packageJsonPath}`);
  const packageJson = readJson(packageJsonPath);
  const dependency = findDeclaredDependency(packageJson, SPECDOJO_PACKAGE);
  if (!dependency) throw new Error(`${SPECDOJO_PACKAGE} is not declared in ${packageJsonPath}`);
  const currentVersion = installedVersion(repoRoot, SPECDOJO_PACKAGE);
  if (!currentVersion) {
    throw new Error(
      `${SPECDOJO_PACKAGE} is not installed under ${path.join(repoRoot, "node_modules")}. Install dependencies first.`,
    );
  }

  const target = await resolveTarget(options, deps);
  deps.write(`specdojo: ${currentVersion} (installed) -> ${target.version} (${target.label})\n`);
  const comparison = compareVersions(target.version, currentVersion);
  if (comparison < 0) {
    throw new Error(
      `The target version ${target.version} is older than the installed ${currentVersion}. To go back, install it with your package manager.`,
    );
  }
  const updating = comparison > 0;
  const manager = detectPackageManager(repoRoot).manager;
  const rollback = buildInstallCommands(manager, [{ dependency, version: currentVersion }]);

  const temporaryDir = updating ? await deps.makeTempDir() : undefined;
  try {
    // 上げる先の版を取り出し、そのお知らせと CHANGELOG を読む。版を変えないときは入っている版のもの。
    const packageRoot = temporaryDir
      ? await deps.materializePackage(
          { name: SPECDOJO_PACKAGE, version: target.version, tarballPath: target.tarballPath },
          temporaryDir,
        )
      : installedRoot(repoRoot, SPECDOJO_PACKAGE);
    if (updating) {
      const changelogPath = path.join(packageRoot, "CHANGELOG.md");
      if (existsSync(changelogPath)) {
        const sections = changelogSectionsBetween(
          readFileSync(changelogPath, "utf8"),
          currentVersion,
          target.version,
        );
        deps.write(
          sections.length === 0
            ? "\nNo CHANGELOG sections between the two versions.\n"
            : `\nCHANGELOG (oldest first):\n\n${sections.map((section) => section.body).join("\n\n")}\n`,
        );
      } else {
        deps.write("\nWARN: CHANGELOG.md is not in the new package.\n");
      }
    }
    const notices = loadNotices(packageRoot);
    warnSplitLayout(options, deps);
    const config = readRawConfig(repoRoot);
    const installCommands = updating
      ? buildInstallCommands(manager, [
          { dependency, version: target.version, tarballPath: target.tarballPath },
          ...(await companionTargets(repoRoot, packageJson, deps)),
        ])
      : [];
    const plan = buildPlan({
      notices,
      projects: configProjects(repoRoot, config),
      currentVersion,
      targetVersion: target.version,
      installCommands,
    });
    deps.write(`\n${formatPlan(plan)}`);
    if (plan.blocked.length > 0) {
      deps.write(
        `\nStopped before running anything; specdojo stays at ${currentVersion} and nothing was changed.\n`,
      );
      return { exitCode: EXIT_FAILED, plan, completed: [] };
    }
    if (options.dryRun) {
      deps.write("\n[dry-run] Nothing was run and no files were changed.\n");
      return { exitCode: EXIT_OK, plan, completed: [] };
    }
    if (!options.yes) {
      if (!deps.interactive) {
        deps.write(
          "\nNot running the plan: this is not an interactive terminal. Run again with --yes to run it, or with --dry-run to only show it.\n",
        );
        return { exitCode: EXIT_STOPPED, plan, completed: [] };
      }
      if (!(await confirm(deps, "\nRun this plan? [y/N]: "))) {
        deps.write("Cancelled; nothing was run and no files were changed.\n");
        return { exitCode: EXIT_STOPPED, plan, completed: [] };
      }
    }

    const done = new Set(options.done ?? []);
    const recordBefore = serializeDistributedFiles(readDistributedFiles(repoRoot));
    /** @type {import("./plan.d.ts").PlanStep[]} */
    const completed = [];
    let installStarted = false;
    let configEdited = false;
    let filesChecked = false;
    const interactiveFiles = deps.interactive && !options.yes;

    /**
     * @param {number} index
     * @param {string} reason
     */
    const fail = (index, reason) => {
      const step = /** @type {import("./plan.d.ts").PlanStep} */ (plan.steps[index]);
      deps.write(`\nFailed at step ${index + 1} [${step.id}]: ${reason}\n`);
      writeCompleted(deps, completed);
      deps.write("How to go back:\n");
      if (!installStarted) {
        deps.write(
          `  - specdojo was not installed; it stays at ${currentVersion} and package.json is unchanged.\n`,
        );
      } else {
        deps.write(
          `  - Go back to specdojo ${currentVersion}: ${rollback.map(formatCommand).join(" && ")}\n`,
        );
      }
      if (configEdited) {
        deps.write(
          `  - The settings were rewritten. Restore them with: git checkout -- ${CONFIG_PATH}\n`,
        );
      } else {
        deps.write("  - The settings were not rewritten.\n");
      }
      if (completed.some((item) => item.kind === "run")) {
        deps.write(
          "  - The specdojo commands listed above are not undone; check their results before running the update again.\n",
        );
      }
      writeRemaining(deps, plan.steps.slice(index + 1));
      return { exitCode: EXIT_FAILED, plan, completed: completed.map((item) => item.id) };
    };

    for (const [index, step] of plan.steps.entries()) {
      deps.write(`\n[${index + 1}/${plan.steps.length}] ${describeStep(step)}\n`);
      if (step.kind === "manual") {
        if (done.has(step.id)) {
          deps.write(`Confirmed as done (--done ${step.id}).\n`);
          completed.push(step);
          continue;
        }
        if (!options.yes && deps.interactive) {
          if (await confirm(deps, "Have you done this step? [y] done, continue / [N] stop: ")) {
            completed.push(step);
            continue;
          }
        }
        const confirmed = [...done, step.id].map((id) => `--done ${id}`).join(" ");
        deps.write(`\nStopped before step ${index + 1} [${step.id}], which is done by hand:\n`);
        deps.write(`  ${step.text ?? ""}\n`);
        writeCompleted(deps, completed);
        writeRemaining(deps, plan.steps.slice(index + 1));
        deps.write(
          `Do this step, then run the update again and confirm it:\n  npx @specdojo/update --to ${target.tarballPath ?? target.version} ${confirmed}\n`,
        );
        if (installStarted) {
          deps.write(
            `specdojo ${target.version} is already installed; if the notice no longer applies, do the steps not run yet by hand.\n`,
          );
        }
        return { exitCode: EXIT_STOPPED, plan, completed: completed.map((item) => item.id) };
      }

      if (step.kind === "edit_config") {
        const configPath = path.join(repoRoot, ...CONFIG_PATH.split("/"));
        const current = readRawConfig(repoRoot);
        if (!current) return fail(index, `${CONFIG_PATH} is missing or is not valid JSON`);
        let next;
        try {
          next = applyConfigEdits(current, step.projectId ?? "", step.operations ?? []);
        } catch (error) {
          if (error instanceof ConfigEditError) return fail(index, error.message);
          throw error;
        }
        const text = serializeConfig(next);
        if (text !== readFileSync(configPath, "utf8")) {
          await writeFile(configPath, text, "utf8");
          configEdited = true;
        }
        completed.push(step);
        continue;
      }

      if (step.kind === "install") {
        installStarted = true;
        for (const command of step.commands ?? []) {
          deps.write(`Running: ${formatCommand(command)}\n`);
          const exitCode = await deps.runCommand(command, repoRoot);
          if (exitCode !== 0) {
            return fail(index, `exit code ${exitCode}: ${formatCommand(command)}`);
          }
        }
        const installed = installedVersion(repoRoot, SPECDOJO_PACKAGE);
        if (installed !== target.version) {
          return fail(
            index,
            `specdojo ${target.version} was expected after installing, but ${installed ?? "nothing"} is installed`,
          );
        }
        completed.push(step);
        continue;
      }

      // run・files: 入っている specdojo で流す。入れる前は今の版、入れた後は上げる先の版であること。
      const expected = step.phase === "before_install" ? currentVersion : target.version;
      const installed = installedVersion(repoRoot, SPECDOJO_PACKAGE);
      if (installed !== expected) {
        return fail(
          index,
          `this step runs with specdojo ${expected}, but ${installed ?? "nothing"} is installed`,
        );
      }
      const args =
        step.kind === "files" && !interactiveFiles
          ? [...(step.args ?? []), "--no-interactive"]
          : (step.args ?? []);
      const command = { command: process.execPath, args: [specdojoBinPath(repoRoot), ...args] };
      const exitCode = await deps.runCommand(command, repoRoot);
      if (exitCode !== 0) {
        if (step.kind === "files") {
          deps.write(
            `WARN: checking the distributed files ended with exit code ${exitCode}. Check them later with: npx specdojo update --files-only\n`,
          );
          continue;
        }
        return fail(index, `exit code ${exitCode}: npx specdojo ${args.join(" ")}`);
      }
      if (step.kind === "files") filesChecked = true;
      completed.push(step);
    }

    const recordChanged =
      serializeDistributedFiles(readDistributedFiles(repoRoot)) !== recordBefore;
    const lockfile = detectPackageManager(repoRoot).lockfile;
    const changed = [
      ...(updating ? ["package.json", ...(lockfile ? [lockfile] : [])] : []),
      ...(configEdited ? [CONFIG_PATH] : []),
      ...(recordChanged ? [DISTRIBUTED_FILES_PATH] : []),
    ];
    /** @type {string[]} */
    const next = [];
    if (updating) {
      next.push(
        `Restart the orchestrator and any running exec run, exec queue run, or routine processes so that they use specdojo ${target.version}.`,
      );
    }
    if (changed.length > 0) {
      next.push(
        `Review and commit the changes (this tool does not run git commit or git push): ${changed.join(", ")}, and the files updated by the distributed-file check.`,
      );
    }
    next.push(
      filesChecked
        ? "Distributed files were checked; review any copies left as they are later with: npx specdojo update --files-only"
        : "Check the distributed files: npx specdojo update --files-only",
    );
    for (const notice of plan.notices) {
      for (const line of notice.verification) {
        next.push(`Confirm (${notice.projectId}: ${notice.noticeId}): ${line}`);
      }
    }
    deps.write("\nDone. Next steps:\n");
    next.forEach((line, index) => deps.write(`  ${index + 1}. ${line}\n`));
    return { exitCode: EXIT_OK, plan, completed: completed.map((item) => item.id) };
  } finally {
    if (temporaryDir) await deps.removeDir(temporaryDir);
  }
}

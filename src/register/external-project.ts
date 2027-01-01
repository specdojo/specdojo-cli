import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { comparableRealPath } from "../shared/comparable-path.js";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import { binShimName, platformSpawn, platformSpawnOptions } from "../shared/platform-spawn.js";
import { COORDINATOR_REGISTER_ACTOR } from "../shared/specdojo-members.js";
import { dump } from "../shared/yaml.js";
import { isCoordinatorAutopilotUpdate } from "./autopilot-update.js";
import { loadRegisterBatch } from "./batch.js";
import { registerOriginRepositoryName } from "./events.js";
import { registerTranslator } from "./messages/index.js";
import { ALLOW_OWNER_MISMATCH_FLAG } from "./owner-mismatch.js";
import { pairSectionOptions, validateSectionFile } from "./section.js";
import {
  getOutputLocale,
  isProjectSyncEnabled,
  loadConfig,
  requireExternalProjectRoot,
  resolveExternalProjectRoot,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoExternalProjectConfig,
} from "../shared/specdojo-config.js";

export const MINIMUM_EXTERNAL_REGISTER_VERSION = "0.4.2";
export const MINIMUM_EXTERNAL_SOURCE_VERSION = "0.4.5";
export const MINIMUM_EXTERNAL_REGISTER_SYNC_VERSION = "0.10.0";
export const MINIMUM_EXTERNAL_BATCH_VERSION = "0.12.0";
// register add に --section / --section-file が入った版（PJR-5N1Q）。
export const MINIMUM_EXTERNAL_SECTION_VERSION = "0.10.0";
// register add に --target-path / --target-rulebook が入った版（PJR-6WQY）。
export const MINIMUM_EXTERNAL_TARGET_PATH_VERSION = "0.4.7";
// register add に --commit-type / --commit-scope が入った版（PJR-TC62）。
export const MINIMUM_EXTERNAL_COMMIT_TYPE_VERSION = "0.6.0";
// register add に --read-only が入った版（PJR-65DF）。
export const MINIMUM_EXTERNAL_READ_ONLY_VERSION = "0.23.0";
// 相手の add event に起票元（origin_project）を残せる版。受信箱（PJR-H9JD）を入れる版に合わせる。
export const MINIMUM_EXTERNAL_ORIGIN_VERSION = "0.17.0";

export type ExternalRegisterAddOptions = {
  project?: string;
  batch?: string;
  type: string;
  track?: string;
  domain?: string[];
  title: string;
  description: string;
  input?: string[];
  priority: string;
  difficulty?: string;
  status: string;
  owner: string;
  registered?: string;
  startOn?: string;
  due: string;
  completed: string;
  conclusion: string;
  approach?: string;
  targetPath?: string;
  targetRulebook?: string;
  target?: string[];
  source?: string[];
  section?: string[];
  sectionFile?: string[];
  from?: string[];
  dependsOn?: string[];
  commitType?: string;
  commitScope?: string;
  readOnly?: boolean;
  id?: string;
  topic?: string;
  by?: string;
  reason?: string;
  allowOwnerMismatch?: boolean;
  originProject?: string;
  originRepository?: string;
  force?: boolean;
  dryRun?: boolean;
  commit?: boolean;
  message?: readonly string[];
};

type SpawnSync = (
  command: string,
  args: readonly string[],
  options: Parameters<typeof spawnSync>[2],
) => SpawnSyncReturns<string>;

function addValue(args: string[], flag: string, value: string | undefined): void {
  if (value !== undefined) args.push(flag, value);
}

/**
 * 呼び出し元の project のうち、相手のリポジトリにも同じ ID の project があるもの（PJR-ERGC）。
 * 値は相手の `external_projects` で呼び出し元のリポジトリのその project を指す別名で、無ければ
 * undefined。`<project>:PJR-XXXX` のままでは相手が自分の項目として読むため、別名へ書き換える。
 */
export type ShadowedCallerProjects = ReadonlyMap<string, string | undefined>;

/**
 * `--from`・`--depends-on` の参照を相手から見た形にする。呼び出し元の別名（`<alias>:PJR-XXXX`）は
 * 相手の実 project ID へ、相手にも同じ ID がある呼び出し元の project（`<project>:PJR-XXXX`）は相手の
 * 別名へ置き換える。相手に別名が無い場合は、相手の項目と取り違えるため止める。
 */
export function rewriteExternalRegisterItemRef(
  value: string,
  alias: string,
  projectId: string,
  shadowed: ShadowedCallerProjects = new Map(),
): string {
  const separator = value.indexOf(":");
  if (separator <= 0) return value;
  const namespace = value.slice(0, separator);
  const rest = value.slice(separator + 1);
  if (namespace === alias) return `${projectId}:${rest}`;
  if (!shadowed.has(namespace)) return value;
  const returnAlias = shadowed.get(namespace);
  if (!returnAlias) {
    throw new Error(
      `Cannot forward ${value} to external project ${alias}: its repository also has a project ` +
        `${namespace}, so it would read the item as its own. Declare this repository in the ` +
        `target's external_projects (project_id "${namespace}") and retry.`,
    );
  }
  return `${returnAlias}:${rest}`;
}

/** Build the target CLI invocation without exposing the caller's local alias to the target. */
export function buildExternalRegisterAddArgs(
  alias: string,
  externalProject: SpecDojoExternalProjectConfig,
  opts: ExternalRegisterAddOptions,
  shadowed: ShadowedCallerProjects = new Map(),
): string[] {
  const rewriteRef = (value: string): string =>
    rewriteExternalRegisterItemRef(value, alias, externalProject.project_id, shadowed);
  if (!opts.batch && (!opts.type || !opts.title)) {
    throw new Error("External register add requires --type and --title (or --batch).");
  }
  const args = [
    "register",
    "add",
    "--project",
    externalProject.project_id,
    ...(opts.batch
      ? ["--batch", opts.batch]
      : [
          "--type",
          opts.type,
          "--title",
          opts.title,
          "--description",
          opts.description,
          "--priority",
          opts.priority,
          "--status",
          opts.status,
          "--owner",
          opts.owner,
          "--due",
          opts.due,
          "--completed",
          opts.completed,
          "--conclusion",
          opts.conclusion,
        ]),
  ];
  if (!opts.batch) {
    addValue(args, "--track", opts.track);
    for (const domain of opts.domain ?? []) addValue(args, "--domain", domain);
    addValue(args, "--difficulty", opts.difficulty);
    addValue(args, "--registered", opts.registered);
    addValue(args, "--start-on", opts.startOn);
    addValue(args, "--approach", opts.approach);
    addValue(args, "--target-path", opts.targetPath);
    addValue(args, "--target-rulebook", opts.targetRulebook);
    for (const input of opts.input ?? []) addValue(args, "--input", input);
    for (const target of opts.target ?? []) addValue(args, "--target", target);
    for (const source of opts.source ?? []) addValue(args, "--source", source);
    for (const source of opts.from ?? []) addValue(args, "--from", rewriteRef(source));
    for (const predecessor of opts.dependsOn ?? []) {
      addValue(args, "--depends-on", rewriteRef(predecessor));
    }
    addValue(args, "--commit-type", opts.commitType);
    addValue(args, "--commit-scope", opts.commitScope);
    if (opts.readOnly) args.push("--read-only");
    addValue(args, "--id", opts.id);
    addValue(args, "--topic", opts.topic);
    for (const { name, file } of pairSectionOptions(opts.section, opts.sectionFile)) {
      args.push("--section", name, "--section-file", file);
    }
  }
  addValue(args, "--by", opts.by);
  addValue(args, "--reason", opts.reason);
  addValue(args, "--origin-project", opts.originProject);
  addValue(args, "--origin-repository", opts.originRepository);
  if (opts.allowOwnerMismatch) args.push(ALLOW_OWNER_MISMATCH_FLAG);
  if (opts.force) args.push("--force");
  if (opts.dryRun) args.push("--dry-run");
  args.push("--commit");
  // `-m` の各値を 1 つずつ `--message` として渡す。相手側で段落として連結するため、
  // 複数渡すとカンマ連結ではなく 1 行の件名にならない（PJR-QTZ7）。help の -m の説明
  // 「each value becomes a paragraph, as in git commit -m」と同じ挙動にする。
  for (const paragraph of externalCommitMessageParagraphs(opts.message)) {
    addValue(args, "--message", paragraph);
  }
  return args;
}

// `git commit -m` と同様、空でない各値を段落として保持する。全て空なら空配列を返し、
// 相手側が既定の commit message を組み立てるよう `--message` を渡さない。
function externalCommitMessageParagraphs(message: readonly string[] | undefined): string[] {
  return (message ?? [])
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "");
}

function versionParts(version: string): [number, number, number] | undefined {
  const match = version.match(/(?:^|\s)v?(\d+)\.(\d+)\.(\d+)(?:\s|$|-)/);
  if (!match) return undefined;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function supportsExternalRegister(version: string): boolean {
  return versionAtLeast(version, MINIMUM_EXTERNAL_REGISTER_VERSION);
}

function versionAtLeast(version: string, required: string): boolean {
  const actual = versionParts(version);
  const minimum = versionParts(required);
  if (!actual || !minimum) return false;
  for (let index = 0; index < actual.length; index += 1) {
    if (actual[index] !== minimum[index]) return actual[index] > minimum[index];
  }
  return true;
}

/** 付けられた指定のうち、相手の版が対応していないものを、必要な版とともに返す（PJR-9212）。 */
function unsupportedAddOptions(opts: ExternalRegisterAddOptions, version: string): string[] {
  const requirements: [flag: string, value: string | true | undefined, minimum: string][] = [
    ["--target-path", opts.targetPath, MINIMUM_EXTERNAL_TARGET_PATH_VERSION],
    ["--target-rulebook", opts.targetRulebook, MINIMUM_EXTERNAL_TARGET_PATH_VERSION],
    ["--commit-type", opts.commitType, MINIMUM_EXTERNAL_COMMIT_TYPE_VERSION],
    ["--commit-scope", opts.commitScope, MINIMUM_EXTERNAL_COMMIT_TYPE_VERSION],
    ["--read-only", opts.readOnly || undefined, MINIMUM_EXTERNAL_READ_ONLY_VERSION],
  ];
  return requirements
    .filter(([, value, minimum]) => value !== undefined && !versionAtLeast(version, minimum))
    .map(([flag, , minimum]) => `${minimum} or newer is required for ${flag}`);
}

function targetSpecdojoExecutable(repoRoot: string): { command: string; args: string[] } {
  const executable = join(repoRoot, "node_modules", ".bin", binShimName("specdojo"));
  if (existsSync(executable)) return { command: executable, args: [] };

  const packagePath = join(repoRoot, "package.json");
  if (existsSync(packagePath)) {
    const pkg: unknown = JSON.parse(readFileSync(packagePath, "utf8"));
    if (pkg && typeof pkg === "object" && "name" in pkg && pkg.name === "specdojo") {
      const entrypoint = join(repoRoot, "dist", "specdojo.js");
      if (!existsSync(entrypoint)) {
        throw new Error(
          `External SpecDojo repository has not been built: ${entrypoint}. ` +
            "Run npm run build in that repository.",
        );
      }
      return { command: process.execPath, args: [entrypoint] };
    }
  }
  throw new Error(
    `External project repository does not have SpecDojo installed: ${executable}. ` +
      `Install specdojo ${MINIMUM_EXTERNAL_REGISTER_VERSION} or newer in that repository.`,
  );
}

/** 主の作業ツリーの実パス（linked worktree は主の作業ツリーへ、symlink は実パスへ寄せる）。 */
export function realRepositoryRoot(rootDir: string): string {
  const root = repositoryIdentityRoot(rootDir);
  try {
    return comparableRealPath(root);
  } catch {
    return root;
  }
}

/** 2 つの場所が同じリポジトリか（linked worktree は主の作業ツリーで、symlink は実パスで比べる）。 */
export function sameRepository(left: string, right: string): boolean {
  return realRepositoryRoot(left) === realRepositoryRoot(right);
}

/** 主の作業ツリーのディレクトリ名から作るリポジトリの名前。設定の `repository_name` は見ない。 */
export function repositoryName(rootDir: string): string {
  return registerOriginRepositoryName(basename(realRepositoryRoot(rootDir)));
}

/**
 * 呼び出し元の project のうち相手のリポジトリにも同じ ID があるものを、相手の `external_projects`
 * で呼び出し元のリポジトリのその project を指す別名へ引く。別名が無ければ値は undefined。
 */
export function shadowedCallerProjects(
  callerRoot: string,
  callerConfig: Pick<SpecDojoConfig, "projects">,
  targetRoot: string,
  targetConfig: Pick<SpecDojoConfig, "projects" | "external_projects"> | null | undefined,
): Map<string, string | undefined> {
  const shadowed = new Map<string, string | undefined>();
  if (!targetConfig) return shadowed;
  const caller = realRepositoryRoot(callerRoot);
  for (const projectId of Object.keys(callerConfig.projects)) {
    if (!Object.hasOwn(targetConfig.projects, projectId)) continue;
    const returnAlias = Object.entries(targetConfig.external_projects ?? {}).find(
      ([, project]) =>
        project.project_id === projectId &&
        realRepositoryRoot(resolveExternalProjectRoot(targetRoot, project)) === caller,
    )?.[0];
    shadowed.set(projectId, returnAlias);
  }
  return shadowed;
}

/** 相手の CLI の help にオプションがあるか。版の番号ではなく実際の入口で確かめる。 */
function targetSupportsOption(
  runTarget: (args: readonly string[]) => SpawnSyncReturns<string>,
  command: readonly string[],
  option: string,
): boolean {
  const help = runTarget([...command, "--help"]);
  return !help.error && help.status === 0 && `${help.stdout ?? ""}`.includes(option);
}

export type ExternalRegisterUpdateOptions = {
  project?: string;
  id?: string;
  autopilot?: string;
  approvalRef?: string;
  by?: string;
  reason?: string;
  dryRun?: boolean;
  commit?: boolean;
  message?: readonly string[];
} & Record<string, unknown>;

/**
 * 承認の参照（`<呼び出し元の project>:PJR-XXXX`）を相手から見た形にする。相手が別のリポジトリなら、
 * 相手の `external_projects` のうち呼び出し元のリポジトリのその project を指す別名へ書き換える。
 * 別名が無ければ相手は参照を引けないため止める。同じリポジトリなら書き換えない。
 */
export function rewriteApprovalRefForTarget(
  approvalRef: string,
  callerRoot: string,
  callerConfig: Pick<SpecDojoConfig, "projects">,
  targetRoot: string,
  targetConfig: Pick<SpecDojoConfig, "external_projects"> | null | undefined,
): string {
  const separator = approvalRef.indexOf(":");
  if (separator <= 0 || sameRepository(callerRoot, targetRoot)) return approvalRef;
  const namespace = approvalRef.slice(0, separator);
  if (!Object.hasOwn(callerConfig.projects, namespace)) return approvalRef;
  const caller = realRepositoryRoot(callerRoot);
  const alias = Object.entries(targetConfig?.external_projects ?? {}).find(
    ([, project]) =>
      project.project_id === namespace &&
      realRepositoryRoot(resolveExternalProjectRoot(targetRoot, project)) === caller,
  )?.[0];
  if (!alias) {
    throw new Error(
      `Cannot forward --approval-ref ${approvalRef}: the target repository ${targetRoot} has no ` +
        `external_projects alias for project ${namespace} in this repository. Declare it and set ` +
        `coordinated_by.project to that alias.`,
    );
  }
  return `${alias}${approvalRef.slice(separator)}`;
}

/** 委ねる `register update` の引数。項目の値は autopilot と承認の参照だけを渡す。 */
export function buildExternalRegisterUpdateArgs(
  externalProject: SpecDojoExternalProjectConfig,
  opts: ExternalRegisterUpdateOptions,
): string[] {
  if (!opts.id || opts.autopilot === undefined) {
    throw new Error("External register update requires --id and --autopilot.");
  }
  const args = [
    "register",
    "update",
    "--project",
    externalProject.project_id,
    "--id",
    opts.id,
    "--autopilot",
    opts.autopilot,
  ];
  addValue(args, "--approval-ref", opts.approvalRef);
  addValue(args, "--by", opts.by);
  addValue(args, "--reason", opts.reason);
  if (opts.dryRun) args.push("--dry-run");
  args.push("--commit");
  for (const paragraph of externalCommitMessageParagraphs(opts.message)) {
    addValue(args, "--message", paragraph);
  }
  return args;
}

/**
 * `--project` が `external_projects` の別名を指す `register update` を相手の CLI に委ねる（PJR-4H83）。
 * 委ねるのは統括の付与（`--by coordinator-orchestrator` の autopilot だけの update）だけで、ほかの
 * update は false を返し、今までどおりの拒否に任せる。相手の CLI が `--approval-ref` を持たなければ、
 * 警告して付与そのものを渡さず、終了コード 1 にする（`coordinator grant` ではその項目が `refused`）。
 * 承認の参照の無い `--autopilot approved` は送り出さない。
 */
export function delegateExternalRegisterUpdate(
  opts: ExternalRegisterUpdateOptions,
  run: SpawnSync = spawnSync as SpawnSync,
): boolean {
  const alias = opts.project?.trim();
  if (!alias) return false;
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`register commands require specdojo.config.json (${configPath})`);
  const externalProject = config.external_projects?.[alias];
  if (!externalProject || !isCoordinatorAutopilotUpdate("update", opts)) return false;
  if (!opts.commit) {
    throw new Error(
      `Cross-repository register update for external project ${alias} requires --commit.`,
    );
  }
  // 承認の参照の無い `--autopilot approved` は、相手の CLI の版にかかわらず送り出さない。
  if (opts.autopilot === "approved" && !opts.approvalRef?.trim()) {
    throw new Error(
      `--by ${COORDINATOR_REGISTER_ACTOR} requires --approval-ref <project>:PJR-XXXX ` +
        `(an approved execution plan) to set --autopilot approved`,
    );
  }

  const repoRoot = requireExternalProjectRoot(rootDir, alias, externalProject);
  const executable = targetSpecdojoExecutable(repoRoot);
  const runTarget = (args: readonly string[]): SpawnSyncReturns<string> => {
    const invocation = platformSpawn(executable.command, [...executable.args, ...args]);
    return run(invocation.command, invocation.args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      ...platformSpawnOptions(invocation),
    });
  };
  const versionResult = runTarget(["--version"]);
  if (versionResult.error || versionResult.status !== 0) {
    const detail =
      versionResult.error?.message ??
      `${versionResult.stderr ?? versionResult.stdout ?? ""}`.trim();
    throw new Error(
      `Failed to inspect SpecDojo version in external project ${alias}` +
        (detail ? `: ${detail}` : "."),
    );
  }
  const version = `${versionResult.stdout ?? ""}`.trim();
  if (!supportsExternalRegister(version)) {
    throw new Error(
      `External project ${alias} uses SpecDojo ${version || "with an unknown version"}; ` +
        `${MINIMUM_EXTERNAL_REGISTER_VERSION} or newer is required for cross-project register update.`,
    );
  }
  const targetConfig = loadConfig(repoRoot).config;
  const forwarded: ExternalRegisterUpdateOptions = { ...opts };
  if (opts.approvalRef) {
    if (!targetSupportsOption(runTarget, ["register", "update"], "--approval-ref")) {
      // 参照を外して渡すと、相手の古い CLI は承認の検査なしに記帳する。付与そのものを渡さない。
      process.stderr.write(
        `WARN: external project ${alias} uses SpecDojo ${version}, which does not know ` +
          `--approval-ref; the grant for ${opts.id ?? "the item"} is not passed. ` +
          `Update SpecDojo in ${alias} and retry.\n`,
      );
      process.exitCode = 1;
      return true;
    }
    forwarded.approvalRef = rewriteApprovalRefForTarget(
      opts.approvalRef,
      rootDir,
      config,
      repoRoot,
      targetConfig,
    );
  }
  const result = runTarget(buildExternalRegisterUpdateArgs(externalProject, forwarded));
  if (result.error) {
    throw new Error(`Failed to run SpecDojo in external project ${alias}: ${result.error.message}`);
  }
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  return true;
}

/**
 * Delegate `register add` when `--project` names an external-project alias.
 * Returns false for a local project so the normal mutation path can continue.
 */
export function delegateExternalRegisterAdd(
  opts: ExternalRegisterAddOptions,
  run: SpawnSync = spawnSync as SpawnSync,
): boolean {
  const alias = opts.project?.trim();
  if (!alias) return false;

  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`register commands require specdojo.config.json (${configPath})`);
  const externalProject = config.external_projects?.[alias];
  if (!externalProject) return false;
  if (!opts.commit) {
    throw new Error(
      `Cross-repository register add for external project ${alias} requires --commit.`,
    );
  }

  // Validate the caller's files before starting even the target version probe.
  const batchItems = opts.batch ? loadRegisterBatch("add", opts.batch, process.cwd()) : undefined;
  if (!opts.batch && (!opts.type || !opts.title)) {
    throw new Error("External register add requires --type and --title (or --batch).");
  }
  const explicitOriginRepository = opts.batch ? undefined : opts.originRepository?.trim();
  if (explicitOriginRepository && !opts.originProject?.trim()) {
    throw new Error("--origin-repository requires --origin-project");
  }
  // 相手の CLI は相手のリポジトリを cwd にして動くため、章のファイルは呼び出し元の cwd から解決した
  // 絶対パスで渡す。章名が相手の template にあるかは、相手の CLI が書き込みの前に検査する。
  const callerDirectory = process.cwd();
  const sections = pairSectionOptions(opts.section, opts.sectionFile).map(({ name, file }) => {
    validateSectionFile(file, callerDirectory);
    return { name, file: resolve(callerDirectory, file) };
  });

  const repoRoot = requireExternalProjectRoot(rootDir, alias, externalProject);
  const executable = targetSpecdojoExecutable(repoRoot);
  const runTarget = (args: readonly string[]): SpawnSyncReturns<string> => {
    const invocation = platformSpawn(executable.command, [...executable.args, ...args]);
    return run(invocation.command, invocation.args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      ...platformSpawnOptions(invocation),
    });
  };
  const versionResult = runTarget(["--version"]);
  if (versionResult.error) {
    throw new Error(
      `Failed to run SpecDojo in external project ${alias}: ${versionResult.error.message}`,
    );
  }
  if (versionResult.status !== 0) {
    const detail = `${versionResult.stderr ?? versionResult.stdout ?? ""}`.trim();
    throw new Error(
      `Failed to inspect SpecDojo version in external project ${alias}` +
        (detail ? `: ${detail}` : "."),
    );
  }
  const version = `${versionResult.stdout ?? ""}`.trim();
  if (batchItems && !versionAtLeast(version, MINIMUM_EXTERNAL_BATCH_VERSION)) {
    throw new Error(
      `External project ${alias} requires SpecDojo ${MINIMUM_EXTERNAL_BATCH_VERSION} or newer for --batch.`,
    );
  }
  if (!supportsExternalRegister(version)) {
    throw new Error(
      `External project ${alias} uses SpecDojo ${version || "with an unknown version"}; ` +
        `${MINIMUM_EXTERNAL_REGISTER_VERSION} or newer is required for cross-project register add.`,
    );
  }
  if (sections.length > 0 && !versionAtLeast(version, MINIMUM_EXTERNAL_SECTION_VERSION)) {
    throw new Error(
      `External project ${alias} uses SpecDojo ${version}; ` +
        `${MINIMUM_EXTERNAL_SECTION_VERSION} or newer is required for --section.`,
    );
  }
  const unsupported = opts.batch ? [] : unsupportedAddOptions(opts, version);
  if (unsupported.length > 0) {
    throw new Error(
      `External project ${alias} uses SpecDojo ${version}; ${unsupported.join("; ")}.`,
    );
  }
  const targetConfig = loadConfig(repoRoot).config;
  const targetProject = targetConfig?.projects[externalProject.project_id];
  if (
    isProjectSyncEnabled(targetProject) &&
    !versionAtLeast(version, MINIMUM_EXTERNAL_REGISTER_SYNC_VERSION)
  ) {
    throw new Error(
      `External project ${alias} enables sync but uses SpecDojo ${version}; ` +
        `${MINIMUM_EXTERNAL_REGISTER_SYNC_VERSION} or newer is required to avoid writing to develop.`,
    );
  }
  if ((opts.source?.length ?? 0) > 0 && !versionAtLeast(version, MINIMUM_EXTERNAL_SOURCE_VERSION)) {
    throw new Error(
      `External project ${alias} uses SpecDojo ${version}; ` +
        `${MINIMUM_EXTERNAL_SOURCE_VERSION} or newer is required for --source.`,
    );
  }

  // 相手が別のリポジトリなら、起票元のリポジトリを渡し、相手にも同じ ID がある呼び出し元の
  // project への参照を相手の別名へ書き換える（PJR-ERGC）。同じリポジトリ（path: "."）なら、
  // 同じ project への起票を起票元として残さない。ただし明示した --origin-repository は、委譲しない
  // 起票と同じく --origin-project と組で渡す（PJR-9212）。
  const otherRepository = !sameRepository(rootDir, repoRoot);
  const shadowed = otherRepository
    ? shadowedCallerProjects(rootDir, config, repoRoot, targetConfig)
    : new Map<string, string | undefined>();
  let originForwarded: ExternalRegisterAddOptions = {
    ...opts,
    section: sections.map(({ name }) => name),
    sectionFile: sections.map(({ file }) => file),
  };
  delete originForwarded.originRepository;
  if (opts.originProject && (otherRepository || explicitOriginRepository)) {
    // 公開しないリポジトリのフォルダの名前を相手に残さないよう、設定の repository_name を先に使う。
    originForwarded.originRepository =
      opts.originRepository?.trim() || config.repository_name || repositoryName(rootDir);
  } else if (opts.originProject === externalProject.project_id) {
    delete originForwarded.originProject;
  }
  if (originForwarded.originProject && !versionAtLeast(version, MINIMUM_EXTERNAL_ORIGIN_VERSION)) {
    // 古い相手は --origin-project を知らず起票ごと失敗するため、起票元を渡さずに続ける。
    process.stderr.write(
      `WARN: external project ${alias} uses SpecDojo ${version}; the origin project is not recorded ` +
        `(${MINIMUM_EXTERNAL_ORIGIN_VERSION} or newer is required), so the item does not appear in its inbox.\n`,
    );
    const {
      originProject: _originProject,
      originRepository: _originRepository,
      ...withoutOrigin
    } = originForwarded;
    originForwarded = withoutOrigin;
  } else if (
    originForwarded.originRepository &&
    !targetSupportsOption(runTarget, ["register", "add"], "--origin-repository")
  ) {
    // 起票元のリポジトリを知らない相手には渡さない。相手と同じ ID の起票元は相手が残さない。
    process.stderr.write(
      `WARN: external project ${alias} uses SpecDojo ${version}, which does not record the origin ` +
        `repository; an item from a project with the same ID does not appear in its inbox.\n`,
    );
    delete originForwarded.originRepository;
  }

  if (
    originForwarded.allowOwnerMismatch &&
    !targetSupportsOption(runTarget, ["register", "add"], ALLOW_OWNER_MISMATCH_FLAG)
  ) {
    // 指定を知らない相手は担当のロールも照合しない。渡すと起票ごと失敗するため、外して続ける。
    process.stderr.write(
      `WARN: external project ${alias} uses SpecDojo ${version}, which does not know ` +
        `${ALLOW_OWNER_MISMATCH_FLAG}; it is not noted in the event reason.\n`,
    );
    delete originForwarded.allowOwnerMismatch;
  }

  if (originForwarded.originRepository) {
    // 相手の登録簿が公開のこともあるため、記録する名前を起票する人に示す。
    const fromDirectory = !opts.originRepository?.trim() && !config.repository_name;
    const t = registerTranslator(getOutputLocale(config));
    const message = t(fromDirectory ? "origin.repositoryFromDirectory" : "origin.repository", {
      name: originForwarded.originRepository,
    });
    process.stderr.write(`${message}\n`);
  }

  let tempDir: string | undefined;
  let result: SpawnSyncReturns<string>;
  try {
    let forwarded = originForwarded;
    if (batchItems) {
      const items = batchItems.map(({ sectionContents, ...item }) => {
        const raw: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(item)) {
          const name = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
          raw[name] =
            key === "from" || key === "dependsOn"
              ? (value as string[]).map((ref) =>
                  rewriteExternalRegisterItemRef(ref, alias, externalProject.project_id, shadowed),
                )
              : value;
        }
        if (sectionContents)
          raw.sections = Object.fromEntries(
            sectionContents.map(({ name, content }) => [name, content]),
          );
        return raw;
      });
      tempDir = mkdtempSync(join(tmpdir(), "specdojo-external-batch-"));
      const batch = join(tempDir, "batch.yaml");
      writeFileSync(batch, dump({ items }), { mode: 0o600 });
      forwarded = { ...originForwarded, batch };
    }
    result = runTarget(buildExternalRegisterAddArgs(alias, externalProject, forwarded, shadowed));
  } finally {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  }
  if (result.error) {
    throw new Error(`Failed to run SpecDojo in external project ${alias}: ${result.error.message}`);
  }
  // 相手側の stdout / stderr を自分の出力へ流し、実行の進捗や失敗の告知を隠さない。
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    // git commit が stdout と stderr の双方へ失敗理由を書くことがある（commitlint は stdout）。
    // 相手側の register コマンド自身で原因を出すようにしているので、ここは終了コードを継承する。
    process.exitCode = result.status ?? 1;
  }
  return true;
}

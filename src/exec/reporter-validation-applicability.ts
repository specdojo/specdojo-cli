// Applicability of executor validations for the reporter facts: which checks a run's changes,
// package.json scripts and dependencies, product repositories, and SpecDojo configuration
// require, and how delegated or composite commands are satisfied by passed ones.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import {
  isMultiRepoProjectWorktree,
  PROJECT_REPO_WORKTREE_DIRNAME,
  resolveRepoRoot,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
  type SpecDojoRepoConfig,
} from "../shared/specdojo-config.js";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import { parseYamlSchemaModeline } from "../kata/yaml-schema-modeline.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  allProjectDocumentsDirectories,
  isInDirectory,
  projectDocumentsDirectory,
} from "../shared/project-document-paths.js";
import { execTranslator, type ExecTranslator } from "./messages/index.js";
import { parseRepoSuffixedCommand } from "./parent-validation.js";
import type { PackageManifestFacts, ReporterEvidence, ReporterFactOptions } from "./reporter.js";
import { isRunRecordPath } from "./run-records.js";
import { repoEnvironmentVariableName } from "./task-repos.js";

export function isProjectConfig(value: unknown): value is SpecDojoProjectConfig {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// `npm test` は単体テストと統合テストの全件ゲートであり、親 runner は同じ範囲を
// `npm run test:unit` と `npm run test:integration` に分けて実行する。
const COMMAND_EQUIVALENTS: Readonly<Record<string, readonly string[]>> = {
  "npm test": ["npm run test:unit", "npm run test:integration"],
};
const MAX_COMPOSITE_DEPTH = 5;

export function normalizeValidationCommand(command: string): string {
  const collapsed = command.trim().replace(/\s+/g, " ");
  if (collapsed === "npm t" || collapsed === "npm run test") return "npm test";
  return collapsed.replace(/^npm run-script /, "npm run ");
}

function scriptNameOf(command: string): string | undefined {
  if (command === "npm test") return "test";
  return /^npm run ([A-Za-z0-9:_.-]+)$/.exec(command)?.[1];
}

// 適用条件の反証では npm が解決する script 名だけを取り出す。後続引数の有無は script の
// 存在を変えない。一方、委譲・合成コマンドの同一性判定は scriptNameOf の完全一致を保つ。
function invokedScriptNameOf(command: string): string | undefined {
  if (command === "npm test") return "test";
  return /^npm run ([A-Za-z0-9:_.-]+)(?:\s|$)/u.exec(command)?.[1];
}

// `npm init` が入れる仮の test script（`echo "Error: no test specified" && exit 1`）。引用符の
// 有無・種類と空白の違いを許す。中身が常に失敗する仮置きなので、適用条件では script がないものとみなす。
const NPM_INIT_PLACEHOLDER_TEST_PATTERN =
  /^echo\s+(["']?)Error:\s*no\s+test\s+specified\1\s*&&\s*exit\s+1\s*;?$/iu;

function isNpmInitPlaceholderTestScript(body: string): boolean {
  return NPM_INIT_PLACEHOLDER_TEST_PATTERN.test(body.trim());
}

// 適用条件の判定で script があるとみなすか。`test` の仮の script は executor と runner の判断を
// そろえるため、ないものとして扱う（PJR-6EF8）。
function hasApplicableScript(
  scripts: Readonly<Record<string, string>>,
  scriptName: string,
): boolean {
  const body = scripts[scriptName];
  if (body === undefined) return false;
  return !(scriptName === "test" && isNpmInitPlaceholderTestScript(body));
}

function npxPackageNameOf(command: string): string | undefined {
  return /^npx\s+((?:@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_.-]+)(?:\s|$)/u.exec(command)?.[1];
}

type SpecdojoCommandApplicability =
  | { recognized: false }
  | { recognized: true; applicable: true }
  | { recognized: true; applicable: false; reason: string }
  | { recognized: true; applicable: undefined };

function specdojoCommandArgs(command: string): string | undefined {
  const normalized = normalizeValidationCommand(command);
  return (
    /^(?:npx\s+)?specdojo\s+(.+)$/u.exec(normalized)?.[1] ??
    /^(?:(?:node --import tsx|npx tsx|tsx)\s+(?:\.\/)?src\/specdojo\.ts|node\s+(?:\.\/)?dist\/specdojo\.js)\s+(.+)$/u.exec(
      normalized,
    )?.[1]
  );
}

function catalogValidateCommandArgs(
  command: string,
  scripts?: Readonly<Record<string, string>>,
): string | undefined {
  const normalized = normalizeValidationCommand(command);
  const direct = specdojoCommandArgs(normalized);
  if (direct !== undefined && /^catalog\s+validate(?:\s|$)/u.test(direct)) {
    return direct;
  }
  const helperMatch =
    /^node\s+(?:--import\s+tsx\s+)?(?:\.\/)?tools\/catalog-validate-if-configured\.mjs(?:\s+(.*))?$/u.exec(
      normalized,
    );
  if (helperMatch) {
    return `catalog validate${helperMatch[1] ? ` ${helperMatch[1]}` : ""}`;
  }
  const scriptMatch = /^npm run ([A-Za-z0-9:_.-]+)(?:\s+(.*))?$/u.exec(normalized);
  if (!scriptMatch) return undefined;
  const [, scriptName, rest] = scriptMatch;
  if (!scriptName || (scripts !== undefined && !hasApplicableScript(scripts, scriptName))) {
    return undefined;
  }
  const suffix = rest ? ` ${rest.replace(/^--\s*/u, "")}` : "";
  if (scriptName === "validate:catalog") {
    return `catalog validate${suffix}`;
  }
  const body = scripts?.[scriptName];
  const bodyArgs = body ? specdojoCommandArgs(body) : undefined;
  if (bodyArgs !== undefined && /^catalog\s+validate(?:\s|$)/u.test(bodyArgs)) {
    return `${bodyArgs}${suffix}`;
  }
  return undefined;
}

/**
 * True for `specdojo grade list` with `--changed-only`, `--dependency-changed`,
 * `--rulebook-changed`, or `--standard-changed`, the freshness checks a review judges through its
 * verdict. Other `grade list` checks keep the usual failed handling.
 */
export function isGradeFreshnessCheck(command: string): boolean {
  const args = specdojoCommandArgs(command);
  return (
    args !== undefined &&
    /^grade\s+list(?:\s|$)/u.test(args) &&
    /(?:^|\s)--(?:changed-only|(?:dependency|rulebook|standard)-changed)(?:\s|=|$)/u.test(args)
  );
}

/**
 * Returns why a validation is owned by the runner rather than the executor. `specdojo index build`
 * writes `.specdojo/doc-index.json`, which agents may not write; the runner regenerates the index
 * while preparing the worktree and before integration, so the executor cannot and need not run it.
 * Other SpecDojo subcommands return undefined and keep their usual `not_run` handling.
 */
export function runnerOwnedValidationReason(
  command: string,
  locale?: OutputLocale,
): string | undefined {
  const args = specdojoCommandArgs(command);
  if (args === undefined || !/^index\s+build(?:\s|$)/u.test(args)) return undefined;
  return execTranslator(locale)("applicability.indexBuild");
}

const RUNNER_MANAGED_EXEC_RECORD_PATTERN =
  /(?:^|\/)exec\/(?:plans|results|evidence|events|\.locks)\//u;
const EXECUTOR_EDITABLE_EXEC_HISTORY_PATTERN = /(?:^|\/)exec\/(?:plans|results)\/.+\.md$/u;

export function executorAttemptPathsForEvidence(
  evidence: ReporterEvidence,
  resultPath?: string,
): ReadonlySet<string> | undefined {
  const entries = [
    ...(evidence.attempt_changes ?? []),
    ...(evidence.runner_context?.runner_managed_attempt_changes ?? []),
  ];
  if (entries.length === 0) return undefined;
  return new Set(
    entries
      .flatMap((change) => changedPathSides(change.path))
      .filter((path) => path !== resultPath),
  );
}

function isRunnerManagedExecRecordPath(
  path: string,
  executorAttemptPaths?: ReadonlySet<string>,
): boolean {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//u, "");
  if (!RUNNER_MANAGED_EXEC_RECORD_PATTERN.test(normalized) && !isRunRecordPath(normalized))
    return false;
  if (
    executorAttemptPaths?.has(normalized) &&
    (EXECUTOR_EDITABLE_EXEC_HISTORY_PATTERN.test(normalized) ||
      (isRunRecordPath(normalized) && /\/(plan|result)\.md$/u.test(normalized)))
  ) {
    return false;
  }
  return true;
}

// 対象を指定した history-links も同じ履歴ファイルの変更条件で判定する。
// 削除されたパスも明示すれば --allow-empty が既定の全件検索へのフォールバックを防ぐ。
function isHistoryLinkTargetPath(path: string, projectDirectories: readonly string[]): boolean {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//u, "");
  if (normalized === "pjr-index.md" || normalized.endsWith("/pjr-index.md")) {
    return false;
  }
  if (isRunRecordPath(normalized) && /\/(plan|result)\.md$/u.test(normalized)) return true;
  return (
    projectDirectories.some((directory) => isInDirectory(normalized, directory)) &&
    /\/(?:controls\/project-register\/pjr-[^/]+|exec\/(?:plans|results)\/.+)\.md$/u.test(normalized)
  );
}

type ChangeScopedValidation = {
  /** Message for the human-readable path condition, used in runner-derived reasons. */
  pathCondition:
    | "applicability.files.yaml"
    | "applicability.files.prettier"
    | "applicability.files.markdown"
    | "applicability.files.history";
  matchesCommand: (command: string) => boolean;
  matchesPath: (path: string, repoRoot: string, projectDirectories: readonly string[]) => boolean;
};

// A YAML with a `specdojo-schema` directive and reason is skipped by `validate:schema:file`
// (exit 0), so requiring the check would only block the task. `none` and `validate=false` are
// treated alike; a directive without reason fails the command, so it still requires the check.
function isSchemaCheckSkippedYaml(path: string, repoRoot: string): boolean {
  const absolute = resolve(repoRoot, path);
  if (!existsSync(absolute)) return false;
  try {
    const info = parseYamlSchemaModeline(readFileSync(absolute, "utf8"));
    return info.directive?.reason !== undefined;
  } catch {
    return false;
  }
}

const isSchemaCheckedYaml = (path: string, repoRoot: string): boolean =>
  hasExtension([".yaml", ".yml"])(path) && !isSchemaCheckSkippedYaml(path, repoRoot);

const hasExtension =
  (extensions: readonly string[]) =>
  (path: string): boolean => {
    const normalized = path.toLowerCase();
    return extensions.some((extension) => normalized.endsWith(extension));
  };

// The command-to-change mapping is kept in one place and mirrors the change-type rows in
// xp-common-conventions-template.md. Checks such as typecheck intentionally remain outside this
// table: PJR-8WBN requires their existing script-based applicability to stay unchanged.
const CHANGE_SCOPED_VALIDATIONS: readonly ChangeScopedValidation[] = [
  {
    pathCondition: "applicability.files.yaml",
    matchesCommand: (command) => /^npm run validate:schema:file(?:\s|$)/u.test(command),
    matchesPath: isSchemaCheckedYaml,
  },
  {
    pathCondition: "applicability.files.prettier",
    matchesCommand: (command) => /^(?:npx\s+)?prettier(?:\s|$)/u.test(command),
    matchesPath: hasExtension([".md", ".ts", ".js", ".json", ".yaml", ".yml"]),
  },
  {
    pathCondition: "applicability.files.markdown",
    matchesCommand: (command) =>
      /^npm run lint:md(?:\s|$)/u.test(command) ||
      /^(?:npx\s+)?(?:markdownlint|markdownlint-cli2)(?:\s|$)/u.test(command) ||
      /^node\s+\S*specdojo-docs-lint\.js\s+markdownlint(?:\s|$)/u.test(command),
    matchesPath: hasExtension([".md"]),
  },
  {
    pathCondition: "applicability.files.history",
    matchesCommand: (command) =>
      /^npm run validate:history-links(?:\s|$)/u.test(command) ||
      /^(?:npx\s+)?specdojo-docs-lint\s+history-links(?:\s|$)/u.test(command) ||
      /^node\s+\S*specdojo-docs-lint\.js\s+history-links(?:\s|$)/u.test(command),
    matchesPath: (path, _repoRoot, projectDirectories) =>
      isHistoryLinkTargetPath(path, projectDirectories),
  },
];

function changedPathSides(path: string): string[] {
  return path.split(" -> ").map((side) => side.replaceAll("\\", "/").replace(/^\.\//u, ""));
}

function deliverableChangedPathSides(
  changedPaths: readonly string[],
  executorAttemptPaths?: ReadonlySet<string>,
): string[] {
  return changedPaths
    .flatMap(changedPathSides)
    .filter((path) => !isRunnerManagedExecRecordPath(path, executorAttemptPaths));
}

function changePathsForCommand(
  changedPaths: readonly string[],
  repoName: string | undefined,
  config: SpecDojoConfig | null,
  projectId: string | undefined,
  executorAttemptPaths?: ReadonlySet<string>,
): string[] {
  const repoNames = declaredRepos(config, projectId).map((repo) => repo.name);
  return deliverableChangedPathSides(changedPaths, executorAttemptPaths).flatMap((path) => {
    if (repoName !== undefined) {
      const prefix = `${repoName}:`;
      return path.startsWith(prefix) ? [path.slice(prefix.length)] : [];
    }
    return repoNames.some((name) => path.startsWith(`${name}:`)) ? [] : [path];
  });
}

function changeScopedValidationApplicability(
  t: ExecTranslator,
  command: string,
  changedPaths: readonly string[] | undefined,
  repoName: string | undefined,
  config: SpecDojoConfig | null,
  projectId: string | undefined,
  executorAttemptPaths?: ReadonlySet<string>,
  repoRoot: string = process.cwd(),
): { recognized: boolean; applicable?: boolean; reason?: string } {
  const validation = CHANGE_SCOPED_VALIDATIONS.find(({ matchesCommand }) =>
    matchesCommand(command),
  );
  if (!validation) return { recognized: false };
  if (changedPaths === undefined) return { recognized: true };
  const relevantPaths = changePathsForCommand(
    changedPaths,
    repoName,
    config,
    projectId,
    executorAttemptPaths,
  );
  // この設定の base_path は project のリポジトリのもので、プロダクトのリポジトリには当てはまらない。
  const projectDirectories = allProjectDocumentsDirectories(repoName === undefined ? config : null);
  return relevantPaths.some((path) => validation.matchesPath(path, repoRoot, projectDirectories))
    ? { recognized: true, applicable: true }
    : {
        recognized: true,
        applicable: false,
        reason: t("applicability.noChange", { files: t(validation.pathCondition) }),
      };
}

function changesReachDirectory(
  changedPaths: readonly string[],
  directory: string,
  executorAttemptPaths?: ReadonlySet<string>,
): boolean {
  return deliverableChangedPathSides(changedPaths, executorAttemptPaths).some((path) =>
    isInDirectory(path, directory),
  );
}

function projectOptionOf(args: string): string | undefined {
  return /(?:^|\s)--project(?:=|\s+)([A-Za-z0-9_-]+)(?=\s|$)/u.exec(args)?.[1];
}

function specdojoCommandApplicability(
  t: ExecTranslator,
  command: string,
  config: SpecDojoConfig | null,
  runProjectId: string | undefined,
  changedPaths?: readonly string[],
  scripts?: Readonly<Record<string, string>>,
  executorAttemptPaths?: ReadonlySet<string>,
): SpecdojoCommandApplicability {
  const directArgs = specdojoCommandArgs(command);
  const catalogArgs = catalogValidateCommandArgs(command, scripts);
  if (directArgs === undefined && catalogArgs === undefined) return { recognized: false };
  const args = catalogArgs ?? directArgs;
  if (args === undefined || !/^catalog\s+validate(?:\s|$)/u.test(args)) {
    return { recognized: true, applicable: undefined };
  }

  const configuredProjectId = config?.current_project;
  // 明示の --project を優先し、次に run の対象 project を使う。current_project は run の対象を
  // 特定できない場合の最後の手段にとどめる（別 project の catalog_path で判定しないため）。
  const projectId =
    projectOptionOf(args) ??
    runProjectId ??
    (typeof configuredProjectId === "string" ? configuredProjectId : undefined);
  const project = projectId ? config?.projects[projectId] : undefined;
  if (!project || typeof project !== "object" || Array.isArray(project)) {
    return { recognized: true, applicable: undefined };
  }
  if (typeof project.catalog_path === "string" && project.catalog_path.trim()) {
    // plan の共通規約は catalog validate を project の文書の置き場（既定は docs/ja/projects/）の
    // 変更（runner が書く exec/ 配下の plan・result などを除く）に限って求める。
    const directory = projectDocumentsDirectory(project);
    if (
      changedPaths !== undefined &&
      !changesReachDirectory(changedPaths, directory, executorAttemptPaths)
    ) {
      return {
        recognized: true,
        applicable: false,
        reason: t("applicability.outsideDirectory", { directory: `${directory}/` }),
      };
    }
    return { recognized: true, applicable: true };
  }
  if (project.catalog_path !== undefined) {
    return { recognized: true, applicable: undefined };
  }
  return {
    recognized: true,
    applicable: false,
    reason: t("applicability.noCatalogPath", { projectId: String(projectId) }),
  };
}

/**
 * Returns the runner-owned reason when a command is mechanically known not to apply. Unknown
 * applicability deliberately returns undefined so an ordinary `not_run` continues to block.
 */
export function mechanicallyNotApplicableReason(
  command: string,
  options: ReporterFactOptions = {},
): string | undefined {
  const t = execTranslator(options.locale);
  const normalized = normalizeValidationCommand(command);
  const config =
    options.specdojoConfig === undefined ? defaultSpecdojoConfig() : options.specdojoConfig;
  const manifest = commandManifest(normalized, options, config);
  const specdojo = specdojoCommandApplicability(
    t,
    manifest.command,
    config,
    options.projectId,
    options.changedPaths,
    manifest.scripts,
    options.executorAttemptPaths,
  );
  if (specdojo.recognized) {
    return specdojo.applicable === false ? specdojo.reason : undefined;
  }
  // プロジェクトにない script・package を、この run が変えたプロダクトが持つなら、対象を示さない
  // コマンドはそのプロダクトのものかもしれない。適用外とは確定しない。
  if (possibleProductTargets(normalized, options, config).length > 0) return undefined;

  const changeScoped = changeScopedValidationApplicability(
    t,
    manifest.command,
    options.changedPaths,
    manifest.repoName,
    config,
    options.projectId,
    options.executorAttemptPaths,
    options.repoRoot,
  );
  if (changeScoped.applicable === false) return changeScoped.reason;
  const packageJson =
    manifest.repoName === undefined
      ? "package.json"
      : t("applicability.repoManifest", { repo: manifest.repoName });
  const scriptName = invokedScriptNameOf(manifest.command);
  if (scriptName !== undefined && !hasApplicableScript(manifest.scripts, scriptName)) {
    const values = { manifest: packageJson, script: scriptName };
    return manifest.scripts[scriptName] === undefined
      ? t("applicability.noScript", values)
      : t("applicability.placeholderScript", values);
  }
  const packageName = npxPackageNameOf(manifest.command);
  if (packageName !== undefined && !manifest.dependencies.has(packageName)) {
    return t("applicability.noPackage", { manifest: packageJson, name: packageName });
  }
  return undefined;
}

export function isValidNotApplicableValidation(
  command: string,
  reason: string | undefined,
  options: ReporterFactOptions,
): boolean {
  if (!reason?.trim()) return false;
  const t = execTranslator(options.locale);
  const normalized = normalizeValidationCommand(command);
  const config =
    options.specdojoConfig === undefined ? defaultSpecdojoConfig() : options.specdojoConfig;
  const manifest = commandManifest(normalized, options, config);
  const specdojo = specdojoCommandApplicability(
    t,
    manifest.command,
    config,
    options.projectId,
    options.changedPaths,
    manifest.scripts,
    options.executorAttemptPaths,
  );
  if (specdojo.recognized) return specdojo.applicable !== true;
  const changeScoped = changeScopedValidationApplicability(
    t,
    manifest.command,
    options.changedPaths,
    manifest.repoName,
    config,
    options.projectId,
    options.executorAttemptPaths,
    options.repoRoot,
  );
  if (changeScoped.applicable === false) return true;
  if (
    changeScoped.applicable === true &&
    /^node\s+\S*specdojo-docs-lint\.js\s+(?:history-links|markdownlint)(?:\s|$)/u.test(
      manifest.command,
    )
  ) {
    return false;
  }
  const scriptName = invokedScriptNameOf(manifest.command);
  if (scriptName !== undefined && hasApplicableScript(manifest.scripts, scriptName)) return false;
  const packageName = npxPackageNameOf(manifest.command);
  if (packageName !== undefined) return !manifest.dependencies.has(packageName);
  return true;
}

type CommandManifest = PackageManifestFacts & {
  /** Command with any product-repository `--prefix` option removed. */
  command: string;
  /** Product repository the command targets; undefined for the project repository. */
  repoName?: string;
};

const PREFIX_OPTION_PATTERN = /(?:^|\s)--prefix(?:=|\s+)("[^"]*"|'[^']*'|\S+)(?=\s|$)/u;

function normalizeRepoPathText(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\.\//u, "").replace(/\/+$/u, "");
}

function declaredRepos(
  config: SpecDojoConfig | null,
  projectId: string | undefined,
): SpecDojoRepoConfig[] {
  const targetProjectId = projectId ?? config?.current_project;
  const project: unknown = targetProjectId ? config?.projects[targetProjectId] : undefined;
  if (!isProjectConfig(project) || !Array.isArray(project.repos)) return [];
  // 設定ファイル由来の値なので、型の宣言に頼らず name と path が文字列の要素だけを使う。
  return project.repos.filter(
    (repo: unknown): repo is SpecDojoRepoConfig =>
      typeof repo === "object" &&
      repo !== null &&
      typeof (repo as { name?: unknown }).name === "string" &&
      typeof (repo as { path?: unknown }).path === "string",
  );
}

/**
 * True when a command references a shell variable without mistaking a longer variable name for
 * the requested one. Both `$NAME` and `${NAME}` forms are recognized.
 */
function referencesShellVariable(command: string, variable: string): boolean {
  if (command.includes("${" + variable + "}")) return true;
  const reference = `$${variable}`;
  let offset = command.indexOf(reference);
  while (offset >= 0) {
    const next = command[offset + reference.length];
    if (next === undefined || !/[A-Za-z0-9_]/u.test(next)) return true;
    offset = command.indexOf(reference, offset + reference.length);
  }
  return false;
}

// task のプロダクトの worktree を指すパス。agent の作業ディレクトリ（`<task>/project/`）からの
// `../<name>` か、隣に exec の project worktree がある `<task>/<name>/` の絶対パス。
function isTaskProductWorktreePath(path: string, repoName: string): boolean {
  if (path === `../${repoName}`) return true;
  return (
    isAbsolute(path) &&
    basename(path) === repoName &&
    isMultiRepoProjectWorktree(join(dirname(path), PROJECT_REPO_WORKTREE_DIRNAME))
  );
}

// 本体の checkout を指す絶対パス（設定の `path` を解決した先）。worktree を使わない run の agent が書く。
function isMainCheckoutPath(path: string, repo: SpecDojoRepoConfig): boolean {
  return (
    isAbsolute(path) &&
    resolve(path) === resolve(repositoryIdentityRoot(specdojoRootDir()), repo.path)
  );
}

function isRepoVariableReference(value: string, repoName: string): boolean {
  const variable = repoEnvironmentVariableName(repoName);
  return value === `$${variable}` || value === "${" + variable + "}";
}

/**
 * Identifies a command that targets a declared product repository through `--prefix <repo>` (the
 * repository name, its configured path or the absolute path it resolves to, the path of its task
 * worktree, or `$SPECDOJO_REPO_<NAME>`), `$SPECDOJO_REPO_<NAME>` / its braced form elsewhere in
 * the command, or a `<repo>:<path>` argument.
 */
function productRepoCommand(
  command: string,
  repos: readonly SpecDojoRepoConfig[],
): { repo: SpecDojoRepoConfig; command: string } | undefined {
  // plan が表示する `<command> (in <repo>)` の形。宣言の無い repo は project のコマンドのまま扱う。
  const suffixed = parseRepoSuffixedCommand(command);
  if (suffixed !== undefined) {
    const suffixRepo = repos.find((candidate) => candidate.name === suffixed.repo);
    if (suffixRepo) {
      return { repo: suffixRepo, command: normalizeValidationCommand(suffixed.command) };
    }
  }
  const prefix = PREFIX_OPTION_PATTERN.exec(command)?.[1];
  if (prefix !== undefined) {
    const value = normalizeRepoPathText(prefix.replace(/^(["'])(.*)\1$/u, "$2"));
    const repo =
      repos.find(
        (candidate) => candidate.name === value || normalizeRepoPathText(candidate.path) === value,
      ) ??
      repos.find(
        (candidate) =>
          isTaskProductWorktreePath(value, candidate.name) ||
          isMainCheckoutPath(value, candidate) ||
          isRepoVariableReference(value, candidate.name),
      );
    if (!repo) return undefined;
    return {
      repo,
      command: normalizeValidationCommand(command.replace(PREFIX_OPTION_PATTERN, " ")),
    };
  }
  const environmentRepo = repos.find((candidate) =>
    referencesShellVariable(command, repoEnvironmentVariableName(candidate.name)),
  );
  if (environmentRepo) return { repo: environmentRepo, command };
  const tokens = command.split(" ");
  const repo = repos.find((candidate) =>
    tokens.some((token) => token.startsWith(`${candidate.name}:`)),
  );
  return repo ? { repo, command } : undefined;
}

const productManifestCache = new Map<string, PackageManifestFacts>();

function productPackageManifest(
  repo: SpecDojoRepoConfig,
  options: ReporterFactOptions,
): PackageManifestFacts {
  const injected = options.productPackageManifests?.[repo.name];
  if (injected) return injected;
  const packageJsonPath = join(resolveRepoRoot(specdojoRootDir(), repo), "package.json");
  const cached = productManifestCache.get(packageJsonPath);
  if (cached) return cached;
  const manifest = readPackageManifest(packageJsonPath);
  productManifestCache.set(packageJsonPath, manifest);
  return manifest;
}

/**
 * Selects the package.json that decides a command's applicability: the product repository's
 * when the command targets one declared by the run's project, otherwise the project repository's.
 */
export function commandManifest(
  command: string,
  options: ReporterFactOptions,
  config: SpecDojoConfig | null,
): CommandManifest {
  const product = productRepoCommand(command, declaredRepos(config, options.projectId));
  if (product) {
    return {
      ...productPackageManifest(product.repo, options),
      command: product.command,
      repoName: product.repo.name,
    };
  }
  return {
    scripts: options.packageScripts ?? defaultPackageScripts(),
    dependencies: options.packageDependencies ?? defaultPackageDependencies(),
    command,
  };
}

function providesCommand(manifest: PackageManifestFacts, command: string): boolean {
  const scriptName = invokedScriptNameOf(command);
  if (scriptName !== undefined) return hasApplicableScript(manifest.scripts, scriptName);
  const packageName = npxPackageNameOf(command);
  return packageName !== undefined && manifest.dependencies.has(packageName);
}

/**
 * Product repositories a command that names no repository may have run in (for example
 * `npm run build` after the agent changed its working directory). Empty when the command names a
 * product, or when the project repository provides the script or package: the agent starts there, so
 * the command is read as the project's. Otherwise every product that this run changed and that
 * provides the script or package is a candidate (every product when the changes are unknown).
 */
export function possibleProductTargets(
  command: string,
  options: ReporterFactOptions,
  config: SpecDojoConfig | null,
): CommandManifest[] {
  const target = commandManifest(command, options, config);
  if (target.repoName !== undefined || providesCommand(target, command)) return [];
  const changedSides = options.changedPaths?.flatMap(changedPathSides);
  return declaredRepos(config, options.projectId)
    .filter(
      (repo) =>
        changedSides === undefined || changedSides.some((path) => path.startsWith(`${repo.name}:`)),
    )
    .map((repo) => ({ ...productPackageManifest(repo, options), command, repoName: repo.name }))
    .filter((manifest) => providesCommand(manifest, command));
}

// package.json の script が npm script の呼び出しを `&&` でつないだだけの合成なら、直下の構成
// コマンドを返す。それ以外（任意のシェル、引数付きなど）は合成として扱わない。
export function compositeComponents(
  command: string,
  scripts: Readonly<Record<string, string>>,
): string[] | undefined {
  const name = scriptNameOf(command);
  const body = name === undefined ? undefined : scripts[name];
  if (body === undefined) return undefined;
  const parts = body.split("&&").map((part) => normalizeValidationCommand(part));
  if (parts.length < 2 || parts.some((part) => scriptNameOf(part) === undefined)) return undefined;
  return parts;
}

// executor は `npm run <name>` の代わりに script の中身（例: `node --import tsx src/specdojo.ts
// catalog validate`）を直接実行して記録することがある。tsx の起動の書き方の違いだけをそろえて比べる。
// 対象のプロジェクトを指定する `--project <id>` は検証の範囲を変えないため、比較では取り除く。
function normalizeScriptBody(command: string): string {
  return normalizeValidationCommand(command)
    .replace(/^(?:node --import tsx|npx tsx) /, "tsx ")
    .replace(/ --project(?:=| )[A-Za-z0-9_-]+(?= |$)/g, "");
}

// 構成コマンドは、それ自体が通っていれば満たす。通っていなければ、同等のコマンドの組、script の
// 中身の直接実行、さらに合成ならその構成コマンドの順に確かめる（runner が合成の script を丸ごと
// 実行して通した場合に、中身を分解して探さないため）。
export function isComponentSatisfied(
  command: string,
  passed: ReadonlySet<string>,
  scripts: Readonly<Record<string, string>>,
  depth = 0,
): boolean {
  if (passed.has(command)) return true;
  if (depth < MAX_COMPOSITE_DEPTH) {
    const components = compositeComponents(command, scripts);
    if (
      components?.every((component) => isComponentSatisfied(component, passed, scripts, depth + 1))
    ) {
      return true;
    }
  }
  const equivalents = COMMAND_EQUIVALENTS[command];
  if (equivalents !== undefined && equivalents.every((equivalent) => passed.has(equivalent))) {
    return true;
  }
  const name = scriptNameOf(command);
  const body = name === undefined ? undefined : scripts[name];
  if (body === undefined) return false;
  const normalizedBody = normalizeScriptBody(body);
  return [...passed].some((candidate) => normalizeScriptBody(candidate) === normalizedBody);
}

let cachedPackageManifest:
  | {
      scripts: Readonly<Record<string, string>>;
      dependencies: ReadonlySet<string>;
    }
  | undefined;
let cachedSpecdojoConfig: SpecDojoConfig | null | undefined;

function defaultPackageManifest(): {
  scripts: Readonly<Record<string, string>>;
  dependencies: ReadonlySet<string>;
} {
  if (cachedPackageManifest) return cachedPackageManifest;
  cachedPackageManifest = readPackageManifest(join(specdojoRootDir(), "package.json"));
  return cachedPackageManifest;
}

export function defaultPackageScripts(): Readonly<Record<string, string>> {
  return defaultPackageManifest().scripts;
}

export function defaultPackageDependencies(): ReadonlySet<string> {
  return defaultPackageManifest().dependencies;
}

export function defaultSpecdojoConfig(): SpecDojoConfig | null {
  if (cachedSpecdojoConfig !== undefined) return cachedSpecdojoConfig;
  const configPath = join(specdojoRootDir(), ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) {
    cachedSpecdojoConfig = null;
    return cachedSpecdojoConfig;
  }
  try {
    const parsed = JSON.parse(readFileSync(configPath, "utf8")) as Partial<SpecDojoConfig>;
    cachedSpecdojoConfig =
      parsed.version === 1 &&
      typeof parsed.projects === "object" &&
      parsed.projects !== null &&
      !Array.isArray(parsed.projects)
        ? (parsed as SpecDojoConfig)
        : null;
  } catch {
    cachedSpecdojoConfig = null;
  }
  return cachedSpecdojoConfig;
}

export function readPackageScripts(packageJsonPath: string): Readonly<Record<string, string>> {
  return readPackageManifest(packageJsonPath).scripts;
}

function readPackageManifest(packageJsonPath: string): {
  scripts: Readonly<Record<string, string>>;
  dependencies: ReadonlySet<string>;
} {
  const empty = { scripts: {}, dependencies: new Set<string>() };
  if (!existsSync(packageJsonPath)) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  } catch (error) {
    process.stderr.write(
      `warning: cannot read package scripts from ${packageJsonPath}: ${String(error)}\n`,
    );
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return empty;
  const manifest = parsed as {
    scripts?: unknown;
    dependencies?: unknown;
    devDependencies?: unknown;
  };
  const scripts =
    typeof manifest.scripts === "object" &&
    manifest.scripts !== null &&
    !Array.isArray(manifest.scripts)
      ? Object.fromEntries(
          Object.entries(manifest.scripts).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        )
      : {};
  const dependencyEntries = [manifest.dependencies, manifest.devDependencies].flatMap((section) =>
    typeof section === "object" && section !== null && !Array.isArray(section)
      ? Object.entries(section).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        )
      : [],
  );
  return { scripts, dependencies: new Set(dependencyEntries.map(([name]) => name)) };
}

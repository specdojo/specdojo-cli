import { rewriteSchemaModeline, schemaModelineRef } from "../shared/schema-modeline.js";
import { createInterface } from "node:readline/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { isSamePlace } from "../shared/comparable-path.js";
import { gitProbe } from "../shared/git.js";
import {
  LOCAL_CONFIG_RELATIVE_PATH,
  readLocalUserNickname,
  repositoryIdentityRoot,
} from "../shared/local-config.js";
import { setLocalUserNickname } from "../shared/local-user-config.js";
import { warnDeprecated } from "../shared/deprecation.js";
import { dump, load } from "../shared/yaml.js";
import {
  catalogTemplateFiles,
  isProjectSize,
  PROJECT_SIZES,
  runScaffold,
  type ProjectSize,
} from "../catalog/scaffold.js";
import { formatPendingGuidance } from "../catalog/scaffold-guidance.js";
import {
  specdojoLocalizedDirectoryPaths,
  type SpecdojoResolutionRoots,
} from "../shared/template-resolution.js";
import { runDevcontainerScaffold, type DevcontainerPreset } from "../devcontainer/scaffold.js";
import { reportProvidersMissingFromContainer } from "../shared/container-providers.js";
import { ORCHESTRATOR_NPM_SCRIPTS, runProviderScaffold } from "../shared/provider-scaffold.js";
import { runGithubActionsScaffold } from "../shared/github-actions-scaffold.js";
import { REQUIRED_DEV_DEPENDENCIES, runLefthookScaffold } from "../shared/lefthook-scaffold.js";
import { ensureMarkdownlintConfig } from "../shared/markdownlint-config.js";
import {
  runSlidevScaffold,
  SLIDEV_DEPENDENCY_NAMES,
  SLIDEV_KATA_PATTERNS,
} from "../shared/slidev-scaffold.js";
import { generateDerivedViewFiles, type RegisterPaths } from "../register/register.js";
import { resolveProjectIntegrationBranch } from "../register/cross-project.js";
import {
  configRosterNicknames,
  defaultWorktreeBase,
  getOutputLocale,
  readConfigUnvalidated,
  projectGitignoreLayout,
  specdojoRootDir,
  type AgentAlias,
  type ProjectMember,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import {
  ensureGitignore,
  formatGitignoreReport,
  gitignorePatternsForLayouts,
} from "../shared/specdojo-gitignore.js";
import {
  ensureGitattributes,
  formatGitattributesReport,
} from "../shared/specdojo-gitattributes.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import {
  DEFAULT_KATA_LOCALE,
  isKataLocale,
  parseKataLocaleOption,
  type KataLocale,
} from "../shared/kata-locale.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  parseOutputLocaleOption,
  type OutputLocale,
} from "../shared/output-locale.js";
import {
  artifactNameFromCatalogTitle,
  loadKnownRoles,
} from "../schedule/strategy-generate-scope.js";
import { syncLockfile, type LockfileNpmRunner, type LockfileSyncOutcome } from "./lockfile-sync.js";
import { initTranslator, type InitTranslator } from "./messages/index.js";
import {
  applyFileUpdate,
  isUsableAgent,
  planExecSettings,
  type AgentRosterTemplate,
  type ExecDefaultsTemplate,
  type ExecSettingsPlan,
} from "./exec-settings-update.js";
import { runDevcontainerHostScript } from "../devcontainer/host-script.js";
import { parseHostPort } from "../devcontainer/host-port.js";
import { resolveRegisterDateTimeZone } from "../register/date.js";
import { docsSiteUrl } from "../shared/docs-site.js";
import {
  decidedTimeZone,
  detectHostTimeZone,
  devcontainerTimeZone,
  formatTimeZoneReport,
  hasDevcontainer,
} from "../shared/host-time-zone.js";
import { sharedTranslator } from "../shared/messages/index.js";
import {
  getProjectCatalogPath,
  getProjectExecutionPath,
  getProjectMembersPath,
  getProjectRegisterPath,
  getProjectRolesPath,
} from "../shared/specdojo-project-paths.js";
import { STANDARD_ROLES } from "../shared/standard-roles.js";
import {
  detectHostOs,
  detectTerminalLanguage,
  environmentNextSteps,
  presetIncludesTmux,
  writeLocalTmuxScript,
} from "./environment.js";

const CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";

export const PROVIDERS = ["claude", "codex", "opencode", "copilot", "antigravity"] as const;
type InitProvider = (typeof PROVIDERS)[number];

const PARENT_VALIDATION_SCRIPTS = {
  "lint-ts": "lint:ts",
  "lint-fm": "lint:fm",
  "lint-md": "lint:md",
  "lint-mermaid": "lint:mermaid",
  "lint-d2": "lint:d2",
  "test-integration": "test:integration",
  "validate-schema": "validate:schema",
  typecheck: "typecheck",
  "test-unit": "test:unit",
  build: "build",
  "format-check": "format:check",
} as const;

export type InitOptions = {
  yes?: boolean;
  project?: string;
  name?: string;
  /** Also decides the language of the CLI text unless outputLocale is given. */
  kataLocale?: string;
  outputLocale?: string;
  register?: boolean;
  nickname?: string;
  displayName?: string;
  provider?: string;
  exec?: boolean;
  catalog?: string;
  devcontainer?: boolean;
  lefthook?: boolean;
  /** With lefthook, the pre-push hook also rejects pushes to refs/heads/main. */
  protectMain?: boolean;
  /** Generates the GitHub Actions workflow; never prompted, only by --github-actions. */
  githubActions?: boolean;
  slidev?: boolean;
  devcontainerPreset?: string;
  /** Host port of the docs site in the Dev Container. */
  devcontainerPort?: string;
  tmux?: boolean;
  workspaceName?: string;
  dryRun?: boolean;
};

export type InitAnswers = {
  orchestratorOnly?: boolean;
  projectId: string;
  projectName: string;
  kataLocale: KataLocale;
  /** 設定に書く `output_locale`。既定の ja のままなら undefined とし、設定にも書かない。 */
  outputLocale?: OutputLocale;
  register: boolean;
  nickname: string;
  displayName: string;
  providers: InitProvider[];
  exec: boolean;
  catalog?: ProjectSize;
  devcontainer: boolean;
  lefthook: boolean;
  slidev: boolean;
  devcontainerPreset?: DevcontainerPreset;
  /** tmux でセッションを保つ（Dev Container なら tmux とホストの本体スクリプト、手元なら local-tmux.sh）。 */
  tmux: boolean;
};

export interface InitPrompter {
  question(prompt: string): Promise<string>;
  close(): void;
}

const DEFAULTS = {
  projectId: "prj-0001",
  projectName: "My Project",
  nickname: "owner",
  displayName: "Project Owner",
  providers: ["codex"] as InitProvider[],
} as const;

// i18n-exempt: 利用者の答えとして受ける語。設定の言語によらず両方の言語を受け、出力しない。
const YES_ANSWERS: readonly string[] = ["y", "yes", "true", "1", "はい"];
// i18n-exempt: 利用者の答えとして受ける語。設定の言語によらず両方の言語を受け、出力しない。
const NO_ANSWERS: readonly string[] = ["n", "no", "false", "0", "いいえ"];

/** オプションの検証の文。オプションの名前と使い方の文（`--help`）にそろえて英語とする。 */
const optionTranslator = initTranslator("en");

function parseBoolean(answer: string, defaultValue: boolean, t: InitTranslator): boolean {
  const normalized = answer.trim().toLowerCase();
  if (!normalized) return defaultValue;
  if (YES_ANSWERS.includes(normalized)) return true;
  if (NO_ANSWERS.includes(normalized)) return false;
  throw new Error(t("prompt.yesNo", { answer }));
}

function parseProviders(
  value: string | undefined,
  t: InitTranslator = optionTranslator,
): InitProvider[] {
  const raw = value?.trim();
  if (!raw) return [...DEFAULTS.providers];
  if (raw === "none" || raw === "-") return [];
  const providers = [
    ...new Set(
      raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
  const unknown = providers.filter(
    (provider): provider is string => !PROVIDERS.includes(provider as InitProvider),
  );
  if (unknown.length > 0) {
    throw new Error(
      t("error.unknownProvider", { names: unknown.join(", "), available: PROVIDERS.join(", ") }),
    );
  }
  return providers as InitProvider[];
}

function parseCatalog(value: string | undefined): ProjectSize | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === "none" || normalized === "-") return undefined;
  if (isProjectSize(normalized)) return normalized;
  throw new Error(`Invalid catalog size: ${value}. Must be ${PROJECT_SIZES.join(", ")}, or none`);
}

function parseDevcontainerPreset(
  value: string | undefined,
  t: InitTranslator = optionTranslator,
): DevcontainerPreset | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === "none" || normalized === "-") return "minimal";
  if (normalized === "minimal" || normalized === "recommended" || normalized === "full") {
    return normalized;
  }
  throw new Error(t("error.devcontainerPreset", { value: value ?? "" }));
}

/** Parse the --devcontainer-preset option, warning about the none / - aliases of minimal. */
function parseDevcontainerPresetOption(value: string | undefined): DevcontainerPreset | undefined {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "none" || normalized === "-") {
    warnDeprecated(
      `init --devcontainer-preset ${normalized}`,
      "Use --devcontainer-preset minimal instead (e.g. `specdojo init --devcontainer --devcontainer-preset minimal`).",
    );
  }
  return parseDevcontainerPreset(value);
}

function validateProjectId(projectId: string, t: InitTranslator = optionTranslator): string {
  if (!/^prj-[0-9]{4,}$/.test(projectId)) {
    throw new Error(t("error.projectId", { value: projectId }));
  }
  return projectId;
}

function validateProjectName(projectName: string, t: InitTranslator = optionTranslator): string {
  if (!projectName.trim()) throw new Error(t("error.projectName"));
  return projectName;
}

function validateNickname(nickname: string, t: InitTranslator = optionTranslator): string {
  if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(nickname)) {
    throw new Error(t("error.nickname", { value: nickname }));
  }
  return nickname;
}

function validateDisplayName(displayName: string, t: InitTranslator = optionTranslator): string {
  if (!displayName.trim()) throw new Error(t("error.displayName"));
  return displayName;
}

function validateExecProviders(
  providers: InitProvider[],
  exec: boolean,
  t: InitTranslator = optionTranslator,
): InitProvider[] {
  if (exec && providers.length === 0) throw new Error(t("error.execProvider"));
  return providers;
}

function validateAnswers(answers: InitAnswers, configuredProject?: string): InitAnswers {
  if (configuredProject === undefined) validateProjectId(answers.projectId);
  validateProjectName(answers.projectName);
  validateNickname(answers.nickname);
  validateDisplayName(answers.displayName);
  validateExecProviders(answers.providers, answers.exec);
  if (answers.devcontainerPreset && !answers.devcontainer) {
    throw new Error("--devcontainer-preset requires --devcontainer");
  }
  return answers;
}

async function promptUntilValid<T>(
  prompter: InitPrompter,
  prompt: string,
  parse: (answer: string) => T,
): Promise<T> {
  while (true) {
    const answer = await prompter.question(prompt);
    try {
      return parse(answer);
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    }
  }
}

/** 言語は 1 回だけ聞き、CLI の文も型と同じ言語にする。`--output-locale` があればそれを優先する。 */
function outputLocaleAnswer(
  options: InitOptions,
  kataLocale: KataLocale,
): { outputLocale?: OutputLocale } {
  const explicit = parseOutputLocaleOption(options.outputLocale, "--output-locale");
  if (explicit) return { outputLocale: explicit };
  return kataLocale === DEFAULT_OUTPUT_LOCALE ? {} : { outputLocale: kataLocale };
}

/** 最初の質問。`--kata-locale` があれば聞かない。質問の文は端末の言語で出す。 */
async function askKataLocale(options: InitOptions, prompter: InitPrompter): Promise<KataLocale> {
  if (options.kataLocale?.trim()) {
    return parseKataLocaleOption(options.kataLocale, "--kata-locale");
  }
  const detected = detectTerminalLanguage();
  const t = initTranslator(detected);
  return promptUntilValid(prompter, t("prompt.language", { default: detected }), (answer) => {
    const value = answer.trim().toLowerCase() || detected;
    if (!isKataLocale(value)) throw new Error(t("prompt.invalidLanguage", { answer }));
    return value;
  });
}

/** 対話の `init` の 3 問（言語・provider・ニックネーム）。project は起動後の会話で作る。 */
async function collectOrchestratorAnswers(
  options: InitOptions,
  prompter: InitPrompter,
  locale: OutputLocale | undefined,
): Promise<InitAnswers> {
  const asked = !options.kataLocale?.trim();
  const kataLocale = await askKataLocale(options, prompter);
  const t = initTranslator(
    (asked ? undefined : locale) ??
      outputLocaleAnswer(options, kataLocale).outputLocale ??
      DEFAULT_OUTPUT_LOCALE,
  );
  const providerDefault = options.provider?.trim() || DEFAULTS.providers.join(",");
  const providers = await promptUntilValid(
    prompter,
    t("prompt.providers", { providers: PROVIDERS.join(", "), default: providerDefault }),
    (answer) => {
      const selected = parseProviders(answer.trim() || providerDefault, t);
      if (!selected.length) throw new Error(t("error.selectProvider"));
      return selected;
    },
  );
  const nicknameDefault = options.nickname?.trim() || DEFAULTS.nickname;
  const nickname = await promptUntilValid(
    prompter,
    t("prompt.nickname", { default: nicknameDefault }),
    (answer) => validateNickname(answer.trim() || nicknameDefault, t),
  );
  const answers = await collectInitAnswers(
    { ...options, kataLocale, provider: providers.join(","), nickname },
    undefined,
    true,
  );
  return { ...answers, orchestratorOnly: true };
}

/**
 * 質問の答えか、オプションと既定値から答えを組み立てる。
 *
 * `locale` は、設定がすでにあるリポジトリの画面の言語。省けば選んだ言語にする。
 * `configuredProject` は設定にある project で、ID の形を問わずその ID を使う。
 */
export async function collectInitAnswers(
  options: InitOptions,
  prompter?: InitPrompter,
  quiet = false,
  locale?: OutputLocale,
  configuredProject?: string,
): Promise<InitAnswers> {
  if (prompter && !options.project && !options.yes) {
    try {
      return await collectOrchestratorAnswers(options, prompter, locale);
    } finally {
      prompter.close();
    }
  }
  if (!prompter) {
    const devcontainer = !!options.devcontainer;
    const explicitPreset = parseDevcontainerPresetOption(options.devcontainerPreset);
    const devcontainerPreset = devcontainer
      ? options.devcontainerPreset === undefined
        ? "recommended"
        : explicitPreset
      : explicitPreset;
    const kataLocale = parseKataLocaleOption(options.kataLocale, "--kata-locale");
    const answers = validateAnswers(
      {
        projectId: configuredProject ?? (options.project?.trim() || DEFAULTS.projectId),
        projectName: options.name?.trim() || DEFAULTS.projectName,
        kataLocale,
        ...outputLocaleAnswer(options, kataLocale),
        register: options.register !== false,
        nickname: options.nickname?.trim() || DEFAULTS.nickname,
        displayName: options.displayName?.trim() || DEFAULTS.displayName,
        providers: parseProviders(options.provider),
        exec: !!options.exec,
        catalog: parseCatalog(options.catalog),
        devcontainer,
        lefthook: !!options.lefthook,
        slidev: !!options.slidev,
        ...(devcontainerPreset ? { devcontainerPreset } : {}),
        tmux: options.tmux ?? (devcontainer && presetIncludesTmux(devcontainerPreset)),
      },
      configuredProject,
    );
    const t = initTranslator(locale ?? answers.outputLocale ?? DEFAULT_OUTPUT_LOCALE);
    for (const [label, used] of [
      [`project=${answers.projectId}`, !options.project && configuredProject === undefined],
      [`name=${answers.projectName}`, !options.name],
      [`kata-locale=${DEFAULT_KATA_LOCALE}`, !options.kataLocale],
      [`nickname=${answers.nickname}`, !options.nickname],
      [`display-name=${answers.displayName}`, !options.displayName],
      [`provider=${answers.providers.join(",")}`, !options.provider],
      ["register=yes", options.register !== false],
      ["exec=no", !options.exec],
      ["catalog=none", !options.catalog],
      ["devcontainer=no", !options.devcontainer],
      ["lefthook=no", !options.lefthook],
      ["slidev=no", options.slidev === undefined],
      ["devcontainer-preset=recommended", devcontainer && options.devcontainerPreset === undefined],
      [`tmux=${answers.tmux ? "yes" : "no"}`, options.tmux === undefined],
    ] as const) {
      if (used && !quiet) process.stdout.write(`${t("screen.default", { label })}\n`);
    }
    return answers;
  }

  try {
    const asked = !options.kataLocale?.trim();
    const kataLocale = await askKataLocale(options, prompter);
    const chosenOutput = outputLocaleAnswer(options, kataLocale);
    const t = initTranslator(
      (asked ? undefined : locale) ?? chosenOutput.outputLocale ?? DEFAULT_OUTPUT_LOCALE,
    );
    const askYesNo = (
      key:
        | "prompt.register"
        | "prompt.exec"
        | "prompt.devcontainer"
        | "prompt.lefthook"
        | "prompt.slidev",
      defaultValue: boolean,
    ): Promise<boolean> =>
      promptUntilValid(prompter, t(key, { default: defaultValue ? "Y/n" : "y/N" }), (answer) =>
        parseBoolean(answer, defaultValue, t),
      );
    const projectDefault = configuredProject ?? (options.project?.trim() || DEFAULTS.projectId);
    const nameDefault = options.name?.trim() || DEFAULTS.projectName;
    const registerDefault = options.register !== false;
    const nicknameDefault = options.nickname?.trim() || DEFAULTS.nickname;
    const displayNameDefault = options.displayName?.trim() || DEFAULTS.displayName;
    const providerDefault = options.provider?.trim() || DEFAULTS.providers.join(",");
    const execDefault = !!options.exec;
    const devcontainerDefault = !!options.devcontainer;
    const lefthookDefault = !!options.lefthook;
    const explicitDevcontainerPreset = parseDevcontainerPresetOption(options.devcontainerPreset);
    const providerPrompt = t("prompt.providers", {
      providers: PROVIDERS.join(", "),
      default: providerDefault,
    });
    // 設定にある project の雛形を足すときは、別の ID を選べないため聞かない。
    const projectId =
      configuredProject ??
      (await promptUntilValid(
        prompter,
        t("prompt.projectId", { default: projectDefault }),
        (answer) => validateProjectId(answer.trim() || projectDefault, t),
      ));
    const projectName = await promptUntilValid(
      prompter,
      t("prompt.projectName", { default: nameDefault }),
      (answer) => validateProjectName(answer.trim() || nameDefault, t),
    );
    const register = await askYesNo("prompt.register", registerDefault);
    const nickname = await promptUntilValid(
      prompter,
      t("prompt.nickname", { default: nicknameDefault }),
      (answer) => validateNickname(answer.trim() || nicknameDefault, t),
    );
    const displayName = await promptUntilValid(
      prompter,
      t("prompt.displayName", { default: displayNameDefault }),
      (answer) => validateDisplayName(answer.trim() || displayNameDefault, t),
    );
    let providers = await promptUntilValid(prompter, providerPrompt, (answer) =>
      parseProviders(answer.trim() || providerDefault, t),
    );
    const exec = await askYesNo("prompt.exec", execDefault);
    if (exec && providers.length === 0) {
      process.stderr.write(`${t("error.execProvider")}\n`);
      providers = await promptUntilValid(prompter, providerPrompt, (answer) =>
        validateExecProviders(parseProviders(answer.trim() || providerDefault, t), true, t),
      );
    }
    const catalog = parseCatalog(options.catalog);
    const devcontainer = await askYesNo("prompt.devcontainer", devcontainerDefault);
    const devcontainerPreset =
      devcontainer && options.devcontainerPreset === undefined
        ? await promptUntilValid(prompter, t("prompt.devcontainerPreset"), (answer) =>
            parseDevcontainerPreset(answer.trim() || "recommended", t)!,
          )
        : explicitDevcontainerPreset;
    const tmuxDefault = options.tmux ?? (devcontainer && presetIncludesTmux(devcontainerPreset));
    const tmux = await promptUntilValid(
      prompter,
      t("prompt.tmux", {
        place: devcontainer ? "Dev Container" : "macOS / WSL / Linux",
        default: tmuxDefault ? "Y/n" : "y/N",
      }),
      (answer) => parseBoolean(answer, tmuxDefault, t),
    );
    const lefthook = await askYesNo("prompt.lefthook", lefthookDefault);
    const slidev = await askYesNo("prompt.slidev", !!options.slidev);
    return validateAnswers(
      {
        projectId,
        projectName,
        kataLocale,
        ...chosenOutput,
        register,
        nickname,
        displayName,
        providers,
        exec,
        catalog,
        devcontainer,
        lefthook,
        slidev,
        ...(devcontainerPreset ? { devcontainerPreset } : {}),
        tmux,
      },
      configuredProject,
    );
  } finally {
    prompter.close();
  }
}

const SHARED_INTEGRATION_BRANCH = "develop";
const STABLE_BRANCH = "main";

/**
 * 新しい project の設定に書く統合ブランチ。`develop` で始めたリポジトリでは、そのまま使えるように
 * 書く。ほかのブランチ（README と Quick Start の手順の `main` を含む）では書かず、既定の
 * `project/<id>/develop` に任せる（`guarded-push` が送る統合ブランチの名前は、この 2 つだけのため）。
 */
function initialIntegrationBranch(repoRoot: string): { integration_branch?: string } {
  // 最初の commit の前でも読めるよう、commit ではなく HEAD の指す名前を読む。
  const head = gitProbe(repoRoot, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  return head.stdout === SHARED_INTEGRATION_BRANCH
    ? { integration_branch: SHARED_INTEGRATION_BRANCH }
    : {};
}

function buildConfig(
  answers: InitAnswers,
  repoRoot: string,
  timeZone: string | undefined,
): SpecDojoConfig {
  const project: SpecDojoProjectConfig = {
    base_path: `docs/ja/projects/${answers.projectId}`,
    ...initialIntegrationBranch(repoRoot),
    ...(answers.catalog ? { catalog_path: "010-deliverables-catalog" } : {}),
    members_path: "030-project-management/pm-members.yaml",
    roles_path: "030-project-management/pm-roles.yaml",
    ...(answers.register ? { project_register_path: "controls/project-register" } : {}),
    project_context: ["prj-overview"],
    run: {
      ...(answers.exec ? { exec_defaults: ".specdojo/exec-defaults.yaml" } : {}),
      worktree_base: defaultWorktreeBase(repoRoot),
      ...(timeZone ? { register_date_timezone: timeZone } : {}),
    },
  };
  return {
    version: 1,
    current_project: answers.projectId,
    kata_locale: answers.kataLocale,
    ...(answers.outputLocale ? { output_locale: answers.outputLocale } : {}),
    ...(answers.exec ? { agent_members_path: ".specdojo/agent-members.yaml" } : {}),
    projects: { [answers.projectId]: project },
  };
}

function writeNewFile(
  repoRoot: string,
  relPath: string,
  content: string,
  dryRun: boolean,
  locale: OutputLocale,
): boolean {
  const t = sharedTranslator(locale);
  const path = join(repoRoot, relPath);
  if (existsSync(path)) {
    process.stdout.write(`${t("scaffold.skipped", { path: relPath })}\n`);
    return false;
  }
  if (dryRun) {
    process.stdout.write(`${t("scaffold.wouldWrite", { path: relPath })}\n`);
    return true;
  }
  mkdirSync(dirname(path), { recursive: true });
  const schemaNames: Record<string, string> = {
    "agent-members.yaml": "agent-members",
    "exec-defaults.yaml": "exec-defaults",
    "pm-members.yaml": "pm-members",
    "pm-roles.yaml": "pm-roles",
  };
  const schemaName = schemaNames[relPath.split("/").at(-1)!];
  if (schemaName && !content.includes("yaml-language-server:"))
    content = `# yaml-language-server: $schema=${schemaModelineRef(path, `docs/specdojo/schemas/v1/${schemaName}.schema.yaml`)}\n${content}`;
  writeFileSync(
    path,
    /\.ya?ml$/.test(path) ? rewriteSchemaModeline(content, path) : content,
    "utf8",
  );
  process.stdout.write(`${t("scaffold.created", { path: relPath })}\n`);
  return true;
}

/**
 * 導入の直後のロール定義。組織定義がまだ無いため、標準のロールをすべて採用した形で始め、`based_on` と
 * `project_note` は書かない。
 */
function roleDefinitions(answers: InitAnswers, t: InitTranslator): string {
  return dump(
    {
      id: `${answers.projectId}:pm-roles`,
      type: "project",
      status: "draft",
      title: t("roles.title", { project: answers.projectName }),
      rulebook: "specdojo:pm-roles-rulebook",
      version: 1,
      project_id: answers.projectId,
      roles: STANDARD_ROLES,
    },
    { lineWidth: 120, noRefs: true },
  );
}

/**
 * 最初の人に割り当てるロール。1 人で始めるときは全部の責務をその人が担うため、すべて割り当てる。
 * 前からあるロール定義は上書きしないので、そこに無いロールは割り当てない。
 */
function firstMemberRoles(repoRoot: string, rolesPath: string | undefined): string[] {
  const known = loadKnownRoles(repoRoot, rolesPath);
  return known.size > 0 ? [...known] : STANDARD_ROLES.map(({ code }) => code);
}

function humanRoster(answers: InitAnswers, roles: string[], t: InitTranslator): string {
  return dump(
    {
      id: `${answers.projectId}:pm-members`,
      type: "project",
      status: "draft",
      title: t("members.title", { project: answers.projectName }),
      rulebook: "specdojo:pm-members-rulebook",
      version: 1,
      project_id: answers.projectId,
      members: [
        {
          nickname: answers.nickname,
          display_name: answers.displayName,
          email: null,
          roles,
          type: "human",
          persona: "final-decision-maker",
          scheduler_strategy: "critical-first",
        },
      ],
    },
    { lineWidth: 120, noRefs: true },
  );
}

function loadInitTemplate<T>(packageRoot: string, filename: string): T {
  return load(readFileSync(join(packageRoot, "templates", filename), "utf8")) as T;
}

type ExecSettings = {
  plan: ExecSettingsPlan;
  rosterTemplate: AgentRosterTemplate;
  defaultsTemplate: ExecDefaultsTemplate;
};

/** agent の名簿と実行の設定に書く内容を決める。足せないファイルがあれば、何も書く前に止める。 */
function planExecConfiguration(
  repoRoot: string,
  packageRoot: string,
  config: SpecDojoConfig,
  answers: InitAnswers,
  locale: OutputLocale,
): ExecSettings {
  const rosterTemplate = loadInitTemplate<AgentRosterTemplate>(
    packageRoot,
    "init-agent-members.yaml",
  );
  const defaultsTemplate = loadInitTemplate<ExecDefaultsTemplate>(
    packageRoot,
    "init-exec-defaults.yaml",
  );
  const plan = planExecSettings({
    repoRoot,
    config,
    projectId: answers.projectId,
    providers: answers.providers,
    rosterTemplate,
    defaultsTemplate,
    locale,
  });
  return { plan, rosterTemplate, defaultsTemplate };
}

function readPackageScripts(repoRoot: string): Readonly<Record<string, string>> {
  const packageJsonPath = join(repoRoot, "package.json");
  if (!existsSync(packageJsonPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(packageJsonPath, "utf8")) as { scripts?: unknown };
    if (!parsed.scripts || typeof parsed.scripts !== "object" || Array.isArray(parsed.scripts)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed.scripts).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

function selectParentValidations(
  repoRoot: string,
  configured: unknown,
  t: InitTranslator,
): string[] {
  const scripts = readPackageScripts(repoRoot);
  const candidates = Array.isArray(configured)
    ? configured.filter((entry): entry is string => typeof entry === "string")
    : [];
  const selected: string[] = [];
  for (const id of candidates) {
    const script = PARENT_VALIDATION_SCRIPTS[id as keyof typeof PARENT_VALIDATION_SCRIPTS];
    if (script && Object.hasOwn(scripts, script)) {
      selected.push(id);
      process.stdout.write(`${t("validation.included", { id, script })}\n`);
    } else {
      const message = script
        ? t("validation.scriptMissing", { id, script })
        : t("validation.unsupported", { id });
      process.stdout.write(`${message}\n`);
    }
  }
  if (selected.length === 0) process.stdout.write(`${t("validation.omitted")}\n`);
  return selected;
}

type ExecAgentNames = { executor: string; reporter: string };

// 別名は向き先の実体が選ばれた provider に含まれる場合だけ残す。別名どうしの連鎖も辿る。
function selectAliases(aliases: AgentAlias[], memberNicknames: Set<string>): AgentAlias[] {
  const targets = new Map(aliases.map((alias) => [alias.nickname, alias.alias_of] as const));
  const resolvesToSelected = (nickname: string): boolean => {
    const seen = new Set<string>();
    let current = nickname;
    while (!seen.has(current)) {
      seen.add(current);
      const target = targets.get(current);
      if (!target) return false;
      if (memberNicknames.has(target)) return true;
      current = target;
    }
    return false;
  };
  return aliases.filter((alias) => resolvesToSelected(alias.nickname));
}

// 次の手順の案内には、利用者が見慣れた別名を優先して示す（実体の名前でも同じ member が動く）。
function preferredAgentName(member: ProjectMember, aliases: AgentAlias[]): string {
  return aliases.find((alias) => alias.alias_of === member.nickname)?.nickname ?? member.nickname;
}

function writeExecConfiguration(
  repoRoot: string,
  settings: ExecSettings,
  providers: InitProvider[],
  locale: OutputLocale,
  dryRun: boolean,
): ExecAgentNames | undefined {
  const { plan, rosterTemplate: memberTemplate, defaultsTemplate } = settings;
  const selected = new Set(providers);
  const members = memberTemplate.members.filter(
    (member) => member.provider && selected.has(member.provider as InitProvider),
  );
  const aliases = selectAliases(
    memberTemplate.aliases ?? [],
    new Set(members.map((member) => member.nickname)),
  );
  // normal の段（medium・easy と全 reporter）と expert の段（hard）を provider ごとに選ぶ。
  // expert の段がない provider（opencode など）は hard も normal の段を使う。
  const pairs = providers.map((provider) => {
    const executor = members.find(
      (member) =>
        member.provider === provider &&
        member.stage_role === "executor" &&
        member.mode === "edit" &&
        member.proficiency !== "expert" &&
        member.proficiency !== "frontier",
    );
    const expertExecutor = members.find(
      (member) =>
        member.provider === provider &&
        member.stage_role === "executor" &&
        member.mode === "edit" &&
        member.proficiency === "expert",
    );
    const reporter = members.find(
      (member) =>
        member.provider === provider &&
        member.stage_role === "reporter" &&
        member.proficiency !== "expert" &&
        member.proficiency !== "frontier",
    );
    if (!executor || !reporter) {
      throw new Error(
        `init-agent-members.yaml must define an edit executor and reporter for ${provider}`,
      );
    }
    const normalExecutor = preferredAgentName(executor, aliases);
    return {
      executor: normalExecutor,
      hardExecutor: expertExecutor ? preferredAgentName(expertExecutor, aliases) : normalExecutor,
      reporter: preferredAgentName(reporter, aliases),
    };
  });
  // 案内には、足した後の名簿で起動できる agent だけを示す。
  const usablePairs = pairs.filter((pair) =>
    [pair.executor, pair.hardExecutor, pair.reporter].every((name) => isUsableAgent(plan, name)),
  );
  const rosterChanged = plan.roster
    ? applyFileUpdate(repoRoot, plan.roster, locale, dryRun)
    : writeNewFile(
        repoRoot,
        plan.rosterPath,
        dump(
          { version: 1, members, ...(aliases.length > 0 ? { aliases } : {}) },
          { lineWidth: 120, noRefs: true },
        ),
        dryRun,
        locale,
      );
  if (plan.defaults) {
    const defaultsChanged = applyFileUpdate(repoRoot, plan.defaults, locale, dryRun);
    if (rosterChanged || defaultsChanged) {
      const t = initTranslator(locale);
      process.stdout.write(`${t("execSettings.routingKept", { path: plan.defaultsPath })}\n`);
      for (const pair of usablePairs) {
        process.stdout.write(`${t("execSettings.routingExample", pair)}\n`);
      }
    }
    return usablePairs[0];
  }
  const route = (
    pairIndex: number,
    action: "stop" | "wait" | "fallback",
    tier: "normal" | "expert" = "normal",
  ) => {
    const executorOf = (pair: (typeof pairs)[number]): string =>
      tier === "expert" ? pair.hardExecutor : pair.executor;
    const resolvedIndex = Math.min(pairIndex, pairs.length - 1);
    const pair = pairs[resolvedIndex]!;
    const fallback = pairs.length > 1 ? pairs[(resolvedIndex + 1) % pairs.length] : undefined;
    return {
      executor_by: executorOf(pair),
      reporter_by: pair.reporter,
      on_rate_limit: action === "fallback" && !fallback ? "stop" : action,
      ...(fallback
        ? {
            fallback_executor_by: executorOf(fallback),
            fallback_reporter_by: fallback.reporter,
          }
        : {}),
    };
  };
  const providerDefaults = Object.fromEntries(
    Object.entries(defaultsTemplate.providers).filter(([provider]) =>
      selected.has(provider as InitProvider),
    ),
  );
  const { providers: _providers, ...commonDefaults } = defaultsTemplate;
  const commonPipeline =
    commonDefaults.pipeline && typeof commonDefaults.pipeline === "object"
      ? (commonDefaults.pipeline as Record<string, unknown>)
      : {};
  const { parent_validations: configuredParentValidations, ...otherPipeline } = commonPipeline;
  const parentValidations = selectParentValidations(
    repoRoot,
    configuredParentValidations,
    initTranslator(locale),
  );
  const configuredDefaults: Record<string, unknown> = {
    ...commonDefaults,
    routing: {
      hard: route(0, "wait", "expert"),
      medium: route(1, "fallback"),
      easy: route(2, "fallback"),
    },
  };
  if (parentValidations.length > 0 || Object.keys(otherPipeline).length > 0) {
    configuredDefaults.pipeline = {
      ...otherPipeline,
      ...(parentValidations.length > 0 ? { parent_validations: parentValidations } : {}),
    };
  } else {
    delete configuredDefaults.pipeline;
  }
  writeNewFile(
    repoRoot,
    plan.defaultsPath,
    dump({ ...configuredDefaults, providers: providerDefaults }, { lineWidth: 120, noRefs: true }),
    dryRun,
    locale,
  );
  return usablePairs[0];
}

/** 設定に置き場が無いものは作らず、足せば作れることが分かるように項目の名前を示す。 */
function reportMissingPath(project: string, key: string, locale: OutputLocale): void {
  process.stdout.write(`${initTranslator(locale)("config.pathMissing", { project, key })}\n`);
}

/**
 * `--nickname` で渡された名前を、このチェックアウトを使う人として手元の設定に保存する。既定の名前は
 * 本人が選んだものではないため保存しない。名簿に無いなどで保存できないときは、雛形の作成を続ける。
 */
function saveGivenNickname(
  repoRoot: string,
  nickname: string,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  if (readLocalUserNickname(repoRoot) === nickname) return;
  const t = sharedTranslator(locale);
  const path = LOCAL_CONFIG_RELATIVE_PATH;
  if (dryRun) {
    const exists = existsSync(join(repositoryIdentityRoot(repoRoot), path));
    process.stdout.write(
      `${t(exists ? "scaffold.wouldUpdate" : "scaffold.wouldWrite", { path })}\n`,
    );
    return;
  }
  try {
    const { created } = setLocalUserNickname(repoRoot, nickname);
    process.stdout.write(`${t(created ? "scaffold.created" : "scaffold.updated", { path })}\n`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${initTranslator(locale)("nickname.notSaved", { nickname, reason })}\n`);
  }
}

function scaffoldRoster(
  repoRoot: string,
  config: SpecDojoConfig,
  answers: InitAnswers,
  givenNickname: string | undefined,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  const project = config.projects[answers.projectId];
  const t = initTranslator(locale);
  const rolesPath = getProjectRolesPath(project);
  if (rolesPath) {
    writeNewFile(repoRoot, rolesPath, roleDefinitions(answers, t), dryRun, locale);
  } else {
    reportMissingPath(answers.projectId, "roles_path", locale);
  }
  const membersPath = getProjectMembersPath(project);
  if (!membersPath) {
    reportMissingPath(answers.projectId, "members_path", locale);
    return;
  }
  const roles = firstMemberRoles(repoRoot, rolesPath);
  writeNewFile(repoRoot, membersPath, humanRoster(answers, roles, t), dryRun, locale);
  if (givenNickname) saveGivenNickname(repoRoot, givenNickname, locale, dryRun);
  // 名簿に無い名前が保存されていると、以後のコマンドは設定の読み込みで止まる。
  const nickname = readLocalUserNickname(repoRoot);
  if (dryRun || nickname === undefined) return;
  const known = configRosterNicknames(repoRoot, config);
  if (known.has(nickname)) return;
  process.stderr.write(
    `${t("nickname.notInRoster", { nickname, known: [...known].sort().join(", ") || "-", path: membersPath })}\n`,
  );
}

function scaffoldRegister(
  repoRoot: string,
  config: SpecDojoConfig,
  answers: InitAnswers,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  if (!answers.register) return;
  const project = config.projects[answers.projectId];
  const registerRel = getProjectRegisterPath(project);
  if (!registerRel) {
    reportMissingPath(answers.projectId, "project_register_path", locale);
    return;
  }
  const registerPath = join(repoRoot, registerRel);
  const paths: RegisterPaths = {
    projectId: answers.projectId,
    projectRegisterPath: registerPath,
    executionPath: join(repoRoot, getProjectExecutionPath(project)),
    pjrIndexPath: join(registerPath, "pjr-index.md"),
    generatedPath: join(registerPath, "generated"),
    controlsGeneratedPath: join(dirname(registerPath), "generated"),
    registerDateTimeZone: resolveRegisterDateTimeZone(config, answers.projectId),
    locale,
  };
  for (const view of generateDerivedViewFiles(paths, "all")) {
    writeNewFile(repoRoot, relative(repoRoot, view.path), view.content, dryRun, locale);
  }
}

/** 成果物カタログの題名から領域の表示名を取る。題名は日本語と英語のどちらの形でも読む。 */
export function catalogDomainName(doc: { domain: string; title?: string }): string {
  return artifactNameFromCatalogTitle(doc.title) ?? (doc.title || doc.domain);
}

const CATALOG_TEMPLATE_DIR = "docs/ja/specdojo/templates";

function catalogTemplateEntries(
  resourceRoots: SpecdojoResolutionRoots,
): Array<{ file: string; domain: string; name: string }> {
  const files = catalogTemplateFiles(
    specdojoLocalizedDirectoryPaths(CATALOG_TEMPLATE_DIR, resourceRoots),
  );
  return [...files.keys()]
    .filter((file) => file.endsWith("-template.yaml"))
    .sort()
    .map((file) => {
      const doc = load(readFileSync(files.get(file) as string, "utf8")) as {
        domain: string;
        title?: string;
      };
      return {
        file,
        domain: doc.domain,
        name: catalogDomainName(doc),
      };
    });
}

function scaffoldCatalog(
  repoRoot: string,
  packageRoot: string,
  config: SpecDojoConfig,
  answers: InitAnswers,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  if (!answers.catalog) return;
  const t = initTranslator(locale);
  const catalogRel = getProjectCatalogPath(config.projects[answers.projectId]);
  if (!catalogRel) return;
  const shared = sharedTranslator(locale);
  const catalogPath = join(repoRoot, catalogRel);
  // 同梱の雛形だけを、init で選んだ型の言語（無ければ ja）で使う。
  const resourceRoots: SpecdojoResolutionRoots = {
    repositoryRoot: packageRoot,
    packageRoot,
    workingKataRepo: null,
    kataLocale: answers.kataLocale,
  };
  const scaffoldOptions = {
    catalogPath,
    templatesPath: join(packageRoot, CATALOG_TEMPLATE_DIR),
    size: answers.catalog,
    projectId: answers.projectId,
    force: false,
    resourceRoots,
  };
  // 索引に宣言するのは、この規模でカタログのファイルがある領域だけにする。
  const planned = runScaffold({ ...scaffoldOptions, dryRun: true });
  if (planned.errors.length > 0) throw new Error(planned.errors.join("\n"));
  const domains = [
    ...new Map(
      catalogTemplateEntries(resourceRoots).map((entry) => [entry.domain, entry]),
    ).values(),
  ].filter(({ domain }) => planned.domains.includes(domain));
  writeNewFile(
    repoRoot,
    join(catalogRel, "dct-index.yaml"),
    dump(
      {
        id: `${answers.projectId}:dct-index`,
        type: "project",
        status: "draft",
        title: t("catalog.title", { project: answers.projectName }),
        rulebook: "specdojo:dct-index-rulebook",
        project_id: answers.projectId,
        size: answers.catalog,
        groups: [
          {
            name: t("catalog.group"),
            domains: domains.map(({ domain, name }) => ({
              domain,
              name,
              overview: t("catalog.overview", { name }),
            })),
          },
        ],
      },
      { lineWidth: 120, noRefs: true },
    ),
    dryRun,
    locale,
  );
  const outcome = dryRun ? planned : runScaffold(scaffoldOptions);
  for (const path of outcome.written)
    process.stdout.write(
      `${shared(dryRun ? "scaffold.wouldWrite" : "scaffold.created", { path: relative(repoRoot, path) })}\n`,
    );
  for (const path of outcome.skipped)
    process.stdout.write(`${shared("scaffold.skipped", { path: relative(repoRoot, path) })}\n`);
  if (outcome.errors.length > 0) throw new Error(outcome.errors.join("\n"));
  process.stdout.write(
    formatPendingGuidance({
      pending: outcome.pending,
      size: answers.catalog,
      locale,
      project: answers.projectId,
    }),
  );
}

/** 最初の `init`（project なし）の設定。言語は既定（ja）と違うときだけ書き、`config init` が引き継ぐ。 */
function buildBootstrapConfig(answers: InitAnswers): SpecDojoConfig {
  return {
    version: 1,
    ...(answers.kataLocale === DEFAULT_KATA_LOCALE ? {} : { kata_locale: answers.kataLocale }),
    ...(answers.outputLocale ? { output_locale: answers.outputLocale } : {}),
    projects: {},
  };
}

/**
 * 設定がすでにあるリポジトリでの答え。設定の型の言語と保存済みのニックネームを引き継ぐ。
 * 型の言語を引き継いだだけのときは、そこから CLI の文の言語を推測しない。
 */
async function collectAnswersForExistingConfig(
  options: InitOptions,
  existing: SpecDojoConfig,
  configuredProject: string | undefined,
  nickname: string | undefined,
  prompter: InitPrompter | undefined,
): Promise<InitAnswers> {
  const inherits = !options.kataLocale?.trim();
  const kept = isKataLocale(existing.kata_locale) ? existing.kata_locale : DEFAULT_KATA_LOCALE;
  const keepsLocale =
    existing.output_locale !== undefined ||
    configuredProject !== undefined ||
    (inherits && !options.outputLocale?.trim());
  const { outputLocale, ...answers } = await collectInitAnswers(
    { ...options, ...(inherits ? { kataLocale: kept } : {}), nickname },
    prompter,
    false,
    keepsLocale ? getOutputLocale(existing) : undefined,
    configuredProject,
  );
  return outputLocale && !keepsLocale ? { ...answers, outputLocale } : answers;
}

/**
 * 雛形を作る対象とする、設定にすでにある project。`projects` が空なら undefined を返す。
 * 設定に無い project を指定されたら、雛形が設定と食い違わないように何も書く前に止める。
 */
function resolveConfiguredProject(
  existing: SpecDojoConfig,
  options: InitOptions,
): string | undefined {
  const known = Object.keys(existing.projects);
  if (known.length === 0) return undefined;
  const t = initTranslator(getOutputLocale(existing));
  const requested = options.project?.trim();
  if (requested && !known.includes(requested)) {
    throw new Error(
      t("config.unknownProject", {
        project: requested,
        path: CONFIG_RELATIVE_PATH,
        known: known.join(", "),
      }),
    );
  }
  const current = existing.current_project;
  const project = requested || (current && known.includes(current) ? current : known[0]);
  if (parseCatalog(options.catalog) && !getProjectCatalogPath(existing.projects[project])) {
    throw new Error(t("config.catalogPathMissing", { project, path: CONFIG_RELATIVE_PATH }));
  }
  return project;
}

function providerScript(provider: InitProvider): string {
  if (provider === "claude") return "orch:opus";
  if (provider === "codex") return "orch:sol";
  if (provider === "antigravity") return "orch:agy";
  return `orch:${provider}`;
}

/** The command that starts the orchestrator here; without a package.json there is no npm script. */
function orchestratorCommand(provider: InitProvider): string {
  const script = providerScript(provider);
  return existsSync(join(specdojoRootDir(), "package.json"))
    ? `npm run ${script}`
    : `npx ${ORCHESTRATOR_NPM_SCRIPTS[provider]![script]}`;
}

/**
 * まだ無い統合ブランチの名前と、それを作るコマンド。`main` で始めたリポジトリでは、commit の後にこのブランチを
 * 作ってから起票する（PJR-CCCY）。今のブランチが統合ブランチのとき（`develop` で始めた場合）と、
 * Git のリポジトリでない場所では undefined を返し、手順を足さない。
 *
 * 起点は `orchestrator brief` の段階 1 と同じ判断にする（PJR-TNS0）。手順の 1 番目の commit の後に
 * 今の commit が `main` に含まれるのは、今のブランチが `main` のときだけのため、そのときだけ `main`
 * を起点に書き、ほかのブランチでは今の commit から分ける。
 */
function missingIntegrationBranch(
  repoRoot: string,
  projectId: string,
  project: SpecDojoProjectConfig | undefined,
): { branch: string; command: string } | undefined {
  if (!project) return undefined;
  const branch = resolveProjectIntegrationBranch(projectId, project);
  const head = gitProbe(repoRoot, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  if (head.status !== 0 || head.stdout === branch) return undefined;
  const refs = gitProbe(repoRoot, [
    "for-each-ref",
    "--format=%(refname)",
    `refs/heads/${branch}`,
    `refs/remotes/*/${branch}`,
  ]);
  if (refs.status !== 0 || refs.stdout !== "") return undefined;
  const start = head.stdout === STABLE_BRANCH ? ` ${STABLE_BRANCH}` : "";
  return { branch, command: `git switch -c ${branch}${start}` };
}

function printNextSteps(
  answers: InitAnswers,
  execAgents: ExecAgentNames | undefined,
  hasCatalogPath: boolean,
  lockfile: LockfileSyncOutcome,
  locale: OutputLocale,
  integrationBranch: { branch: string; command: string } | undefined,
): void {
  const t = initTranslator(locale);
  const firstProvider = answers.providers[0];
  const command = firstProvider ? orchestratorCommand(firstProvider) : undefined;
  if (answers.orchestratorOnly && command) {
    process.stdout.write(`${t("next.bootstrap", { command })}\n`);
    return;
  }
  const steps = [
    ...(lockfile === "manual" ? [t("next.lockfile")] : []),
    t("next.commit"),
    ...(integrationBranch ? [t("next.branch", integrationBranch)] : []),
    command ? t("next.orchestrator", { command }) : t("next.firstItem"),
    ...(execAgents ? [t("next.exec", execAgents)] : []),
  ];
  const environment = environmentNextSteps(
    { devcontainer: answers.devcontainer, tmux: answers.tmux },
    detectHostOs(),
    locale,
  );
  const lines = [
    t("next.title"),
    ...steps.map((step, index) => `  ${index + 1}. ${step}`),
    ...(hasCatalogPath
      ? []
      : [t("next.catalog", { url: docsSiteUrl("guides/quick-start-guide", locale) })]),
    t("next.environment"),
    ...environment.map((step) => `  - ${step}`),
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}

export async function runInit(
  options: InitOptions,
  deps?: {
    prompter?: InitPrompter;
    completeBootstrap?: boolean;
    runLockfileNpm?: LockfileNpmRunner;
  },
): Promise<void> {
  const repoRoot = specdojoRootDir();
  if (isSamePlace(repoRoot, tmpdir())) {
    throw new Error("Refusing to initialize specdojo directly under temporary directory root.");
  }
  const packageRoot = specdojoPackageRootDir();
  const interactive = !options.yes && !options.project && !!process.stdin.isTTY && !process.env.CI;
  const existing = readConfigUnvalidated(repoRoot);
  if (!existing && existsSync(join(repoRoot, CONFIG_RELATIVE_PATH))) {
    const language =
      parseOutputLocaleOption(options.outputLocale, "--output-locale") ??
      (interactive && !options.kataLocale?.trim()
        ? detectTerminalLanguage()
        : parseKataLocaleOption(options.kataLocale, "--kata-locale"));
    throw new Error(initTranslator(language)("config.unreadable", { path: CONFIG_RELATIVE_PATH }));
  }
  // 対話を始める前に止められる誤りは、ここまでに見つける。
  const configuredProject = existing ? resolveConfiguredProject(existing, options) : undefined;
  const savedNickname = options.nickname ?? readLocalUserNickname(repoRoot);
  const prompter =
    deps?.prompter ??
    (interactive ? createInterface({ input: process.stdin, output: process.stdout }) : undefined);
  const answers = existing
    ? await collectAnswersForExistingConfig(
        options,
        existing,
        configuredProject,
        savedNickname,
        prompter,
      )
    : await collectInitAnswers({ ...options, nickname: savedNickname }, prompter);
  if (options.protectMain && !answers.lefthook) {
    throw new Error("--protect-main requires lefthook (--lefthook or answering yes)");
  }
  const dryRun = !!options.dryRun;
  // ファイルを書き始める前に、番号の誤りを止める。
  const hostPort =
    options.devcontainerPort === undefined
      ? undefined
      : parseHostPort(options.devcontainerPort, "--devcontainer-port");
  if (hostPort !== undefined && !answers.devcontainer) {
    throw new Error("--devcontainer-port requires --devcontainer");
  }

  // 対話の `init` が作る空の `projects` には、最初の project を足して設定を仕上げる。
  const completesFirstConfig =
    !!existing && configuredProject === undefined && !answers.orchestratorOnly;
  // すでに選ばれている CLI の文の言語は上書きしない。
  const keptLocale =
    existing?.output_locale === undefined ? {} : { output_locale: existing.output_locale };
  const createsProject = completesFirstConfig || (!existing && !answers.orchestratorOnly);
  const projectTimeZone = createsProject ? detectHostTimeZone() : undefined;
  const newConfig = () =>
    buildConfig(answers, repoRoot, projectTimeZone && decidedTimeZone(projectTimeZone));
  const config: SpecDojoConfig = completesFirstConfig
    ? { ...existing, ...newConfig(), ...keptLocale }
    : (existing ?? (answers.orchestratorOnly ? buildBootstrapConfig(answers) : newConfig()));
  // .devcontainer/ を作る前に、前からあったものかを確かめておく。
  const devcontainerExists = hasDevcontainer(repoRoot);
  const createsDevcontainer = answers.devcontainer && !devcontainerExists;
  const timeZone =
    projectTimeZone ?? (createsDevcontainer ? devcontainerTimeZone(config) : undefined);
  const locale = getOutputLocale(config);
  const execSettings = answers.exec
    ? planExecConfiguration(repoRoot, packageRoot, config, answers, locale)
    : undefined;
  const content = `${JSON.stringify(config, null, 2)}\n`;
  if (completesFirstConfig) {
    process.stdout.write(
      `${sharedTranslator(locale)(dryRun ? "scaffold.wouldUpdate" : "scaffold.updated", { path: CONFIG_RELATIVE_PATH })}\n`,
    );
    if (!dryRun) writeFileSync(join(repoRoot, CONFIG_RELATIVE_PATH), content, "utf8");
  }
  const wroteConfig =
    completesFirstConfig || writeNewFile(repoRoot, CONFIG_RELATIVE_PATH, content, dryRun, locale);
  const gitignore = ensureGitignore(
    repoRoot,
    gitignorePatternsForLayouts(Object.values(config.projects).map(projectGitignoreLayout)),
    { dryRun, locale },
  );
  process.stdout.write(formatGitignoreReport(gitignore, dryRun, locale));
  process.stdout.write(
    formatGitattributesReport(ensureGitattributes(repoRoot, { dryRun, locale }), dryRun, locale),
  );
  if (!answers.orchestratorOnly) {
    scaffoldRoster(repoRoot, config, answers, options.nickname?.trim(), locale, dryRun);
    scaffoldRegister(repoRoot, config, answers, locale, dryRun);
  } else if (wroteConfig) {
    if (dryRun) {
      const path = LOCAL_CONFIG_RELATIVE_PATH;
      process.stdout.write(`${sharedTranslator(locale)("scaffold.wouldWrite", { path })}\n`);
    } else {
      setLocalUserNickname(repoRoot, answers.nickname, { allowUnconfigured: true });
    }
  }

  for (const provider of answers.providers) {
    await runProviderScaffold(provider, {
      packageRoot,
      repoRoot,
      force: false,
      dryRun,
      showNextSteps: false,
      locale,
    });
  }
  const execAgents = execSettings
    ? writeExecConfiguration(repoRoot, execSettings, answers.providers, locale, dryRun)
    : undefined;
  if (!answers.orchestratorOnly) {
    scaffoldCatalog(repoRoot, packageRoot, config, answers, locale, dryRun);
  }
  if (answers.devcontainer) {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      workspaceName: options.workspaceName,
      // The value written above, so --dry-run (which does not write the config) agrees. An
      // existing config is kept, and the scaffold reads worktree_base from it. Without a project,
      // the scaffold uses the value that a later init writes for the first one.
      ...(wroteConfig
        ? { worktreeBase: config.projects[answers.projectId]?.run?.worktree_base }
        : {}),
      timeZone: (timeZone && decidedTimeZone(timeZone)) ?? null,
      preset: answers.devcontainerPreset,
      ...(hostPort === undefined ? {} : { hostPort }),
      providers: answers.providers,
      editors: [],
      ollama: false,
      cron: false,
      tmux: answers.tmux,
      force: false,
      dryRun,
      locale,
    });
    if (answers.tmux) {
      await runDevcontainerHostScript({
        packageRoot,
        repoRoot,
        keepExisting: true,
        dryRun,
        locale,
      });
    }
  } else {
    await reportProvidersMissingFromContainer(repoRoot, answers.providers, locale);
    if (answers.tmux) await writeLocalTmuxScript({ packageRoot, repoRoot, dryRun, locale });
  }
  if (answers.lefthook) {
    await runLefthookScaffold({
      packageRoot,
      repoRoot,
      config,
      slidevKataPatterns: answers.slidev ? SLIDEV_KATA_PATTERNS : [],
      protectMain: !!options.protectMain,
      force: false,
      dryRun,
      locale,
    });
  }
  if (options.githubActions) {
    await runGithubActionsScaffold({ packageRoot, repoRoot, config, force: false, dryRun, locale });
  }
  if (answers.slidev) {
    await runSlidevScaffold({ repoRoot, dryRun, locale });
  }
  if (!answers.lefthook && !answers.slidev) ensureMarkdownlintConfig(repoRoot, dryRun, locale);
  const lockfile = syncLockfile({
    repoRoot,
    names: [
      ...(answers.lefthook ? REQUIRED_DEV_DEPENDENCIES : []),
      ...(answers.slidev ? SLIDEV_DEPENDENCY_NAMES : []),
    ],
    dryRun,
    locale,
    runNpm: deps?.runLockfileNpm,
  });

  if (timeZone) {
    process.stdout.write(
      formatTimeZoneReport({
        decision: timeZone,
        project: createsProject ? answers.projectId : undefined,
        devcontainer: createsDevcontainer ? "created" : devcontainerExists ? "kept" : undefined,
        locale,
      }),
    );
  }
  const hasCatalogPath = !!config.projects[answers.projectId]?.catalog_path;
  const integrationBranch = missingIntegrationBranch(
    repoRoot,
    answers.projectId,
    config.projects[answers.projectId],
  );
  printNextSteps(answers, execAgents, hasCatalogPath, lockfile, locale, integrationBranch);
}

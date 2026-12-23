import { rewriteSchemaModeline, schemaModelineRef } from "../shared/schema-modeline.js";
import { createInterface } from "node:readline/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { LOCAL_CONFIG_RELATIVE_PATH, readLocalUserNickname } from "../shared/local-config.js";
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
import { runProviderScaffold } from "../shared/provider-scaffold.js";
import { runGithubActionsScaffold } from "../shared/github-actions-scaffold.js";
import { runLefthookScaffold } from "../shared/lefthook-scaffold.js";
import { ensureMarkdownlintConfig } from "../shared/markdownlint-config.js";
import { runSlidevScaffold, SLIDEV_KATA_PATTERNS } from "../shared/slidev-scaffold.js";
import { generateDerivedViewFiles, type RegisterPaths } from "../register/register.js";
import {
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
  KATA_LOCALES,
  parseKataLocaleOption,
  type KataLocale,
} from "../shared/kata-locale.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  parseOutputLocaleOption,
  type OutputLocale,
} from "../shared/output-locale.js";
import { artifactNameFromCatalogTitle } from "../schedule/strategy-generate-scope.js";
import { initTranslator, type InitTranslator } from "./messages/index.js";
import { runDevcontainerHostScript } from "../devcontainer/host-script.js";
import {
  detectHostOs,
  environmentNextSteps,
  presetIncludesTmux,
  writeLocalTmuxScript,
} from "./environment.js";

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

function parseBoolean(answer: string, defaultValue: boolean, locale?: OutputLocale): boolean {
  const normalized = answer.trim().toLowerCase();
  if (!normalized) return defaultValue;
  if (YES_ANSWERS.includes(normalized)) return true;
  if (NO_ANSWERS.includes(normalized)) return false;
  throw new Error(initTranslator(locale)("prompt.yesNo", { answer }));
}

function parseProviders(value: string | undefined): InitProvider[] {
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
    throw new Error(`Unknown provider: ${unknown.join(", ")}. Available: ${PROVIDERS.join(", ")}`);
  }
  return providers as InitProvider[];
}

function parseCatalog(value: string | undefined): ProjectSize | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === "none" || normalized === "-") return undefined;
  if (isProjectSize(normalized)) return normalized;
  throw new Error(`Invalid catalog size: ${value}. Must be ${PROJECT_SIZES.join(", ")}, or none`);
}

function parseDevcontainerPreset(value: string | undefined): DevcontainerPreset | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === "none" || normalized === "-") return "minimal";
  if (normalized === "minimal" || normalized === "recommended" || normalized === "full") {
    return normalized;
  }
  throw new Error(
    `Invalid Dev Container preset: ${value}. Must be minimal, recommended, full, or none`,
  );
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

function validateProjectId(projectId: string): string {
  if (!/^prj-[0-9]{4,}$/.test(projectId)) {
    throw new Error(`Invalid project ID: ${projectId}. Expected prj-0001 style`);
  }
  return projectId;
}

function validateProjectName(projectName: string): string {
  if (!projectName.trim()) throw new Error("Project name must not be empty");
  return projectName;
}

function validateNickname(nickname: string): string {
  if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(nickname)) {
    throw new Error(`Invalid nickname: ${nickname}`);
  }
  return nickname;
}

function validateDisplayName(displayName: string): string {
  if (!displayName.trim()) throw new Error("Display name must not be empty");
  return displayName;
}

function validateExecProviders(providers: InitProvider[], exec: boolean): InitProvider[] {
  if (exec && providers.length === 0) {
    throw new Error("--exec requires at least one --provider");
  }
  return providers;
}

function validateAnswers(answers: InitAnswers): InitAnswers {
  validateProjectId(answers.projectId);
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

export async function collectInitAnswers(
  options: InitOptions,
  prompter?: InitPrompter,
  quiet = false,
  locale?: OutputLocale,
): Promise<InitAnswers> {
  if (prompter && !options.project && !options.yes) {
    try {
      const providerDefault = options.provider?.trim() || DEFAULTS.providers.join(",");
      const providers = await promptUntilValid(
        prompter,
        `Orchestrator providers (${PROVIDERS.join(", ")}) [${providerDefault}]: `,
        (answer) => {
          const selected = parseProviders(answer.trim() || providerDefault);
          if (!selected.length) throw new Error("Select at least one orchestrator provider");
          return selected;
        },
      );
      const nicknameDefault = options.nickname?.trim() || DEFAULTS.nickname;
      const nickname = await promptUntilValid(
        prompter,
        `Your nickname [${nicknameDefault}]: `,
        (answer) => validateNickname(answer.trim() || nicknameDefault),
      );
      return {
        ...(await collectInitAnswers(
          { ...options, provider: providers.join(","), nickname },
          undefined,
          true,
        )),
        orchestratorOnly: true,
      };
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
    const answers = validateAnswers({
      projectId: options.project?.trim() || DEFAULTS.projectId,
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
      slidev: options.slidev ?? (devcontainer && devcontainerPreset === "full"),
      ...(devcontainerPreset ? { devcontainerPreset } : {}),
      tmux: options.tmux ?? (devcontainer && presetIncludesTmux(devcontainerPreset)),
    });
    for (const [label, used] of [
      ["project", !options.project],
      ["name", !options.name],
      [`kata-locale=${DEFAULT_KATA_LOCALE}`, !options.kataLocale],
      ["nickname", !options.nickname],
      ["display-name", !options.displayName],
      ["provider", !options.provider],
      ["register=yes", options.register !== false],
      ["exec=no", !options.exec],
      ["catalog=none", !options.catalog],
      ["devcontainer=no", !options.devcontainer],
      ["lefthook=no", !options.lefthook],
      [`slidev=${answers.slidev ? "yes" : "no"}`, options.slidev === undefined],
      ["devcontainer-preset=recommended", devcontainer && options.devcontainerPreset === undefined],
      [`tmux=${answers.tmux ? "yes" : "no"}`, options.tmux === undefined],
    ] as const) {
      if (used && !quiet) process.stdout.write(`Using default: ${label}\n`);
    }
    return answers;
  }

  let promptLocale = locale;
  const parseYesNo = (answer: string, defaultValue: boolean): boolean =>
    parseBoolean(answer, defaultValue, promptLocale);
  try {
    const projectDefault = options.project?.trim() || DEFAULTS.projectId;
    const nameDefault = options.name?.trim() || DEFAULTS.projectName;
    const kataLocaleDefault = parseKataLocaleOption(options.kataLocale, "--kata-locale");
    const registerDefault = options.register !== false;
    const nicknameDefault = options.nickname?.trim() || DEFAULTS.nickname;
    const displayNameDefault = options.displayName?.trim() || DEFAULTS.displayName;
    const providerDefault = options.provider?.trim() || DEFAULTS.providers.join(",");
    const execDefault = !!options.exec;
    const devcontainerDefault = !!options.devcontainer;
    const lefthookDefault = !!options.lefthook;
    const explicitDevcontainerPreset = parseDevcontainerPresetOption(options.devcontainerPreset);
    const providerPrompt = `Orchestrator providers (${PROVIDERS.join(", ")}) [${providerDefault}]: `;
    const projectId = await promptUntilValid(
      prompter,
      `Project ID [${projectDefault}]: `,
      (answer) => validateProjectId(answer.trim() || projectDefault),
    );
    const projectName = await promptUntilValid(
      prompter,
      `Project name [${nameDefault}]: `,
      (answer) => validateProjectName(answer.trim() || nameDefault),
    );
    const kataLocale = await promptUntilValid(
      prompter,
      `Language of the kata and CLI text (${KATA_LOCALES.join(" / ")}) [${kataLocaleDefault}]: `,
      (answer) => parseKataLocaleOption(answer.trim() || kataLocaleDefault, "kata language"),
    );
    const chosenOutput = outputLocaleAnswer(options, kataLocale);
    promptLocale = chosenOutput.outputLocale ?? locale;
    const register = await promptUntilValid(
      prompter,
      `Create a project register? [${registerDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, registerDefault),
    );
    const nickname = await promptUntilValid(
      prompter,
      `Your nickname [${nicknameDefault}]: `,
      (answer) => validateNickname(answer.trim() || nicknameDefault),
    );
    const displayName = await promptUntilValid(
      prompter,
      `Your display name [${displayNameDefault}]: `,
      (answer) => validateDisplayName(answer.trim() || displayNameDefault),
    );
    let providers = await promptUntilValid(prompter, providerPrompt, (answer) =>
      parseProviders(answer.trim() || providerDefault),
    );
    const exec = await promptUntilValid(
      prompter,
      `Delegate work to agents (exec)? [${execDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, execDefault),
    );
    if (exec && providers.length === 0) {
      process.stderr.write("--exec requires at least one --provider\n");
      providers = await promptUntilValid(prompter, providerPrompt, (answer) =>
        validateExecProviders(parseProviders(answer.trim() || providerDefault), true),
      );
    }
    const catalog = parseCatalog(options.catalog);
    const devcontainer = await promptUntilValid(
      prompter,
      `Create a Dev Container? [${devcontainerDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, devcontainerDefault),
    );
    const devcontainerPreset =
      devcontainer && options.devcontainerPreset === undefined
        ? await promptUntilValid(
            prompter,
            "Dev Container preset (minimal, recommended, full) [recommended]: ",
            (answer) => parseDevcontainerPreset(answer.trim() || "recommended")!,
          )
        : explicitDevcontainerPreset;
    const tmuxDefault = options.tmux ?? (devcontainer && presetIncludesTmux(devcontainerPreset));
    const tmux = await promptUntilValid(
      prompter,
      `Keep agent sessions running with tmux (${devcontainer ? "Dev Container" : "macOS / WSL / Linux"})? [${tmuxDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, tmuxDefault),
    );
    const lefthook = await promptUntilValid(
      prompter,
      `Create Git hooks with lefthook? [${lefthookDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, lefthookDefault),
    );
    const slidevDefault = options.slidev ?? (devcontainer && devcontainerPreset === "full");
    const slidev = await promptUntilValid(
      prompter,
      `Set up Slidev for kata? [${slidevDefault ? "Y/n" : "y/N"}]: `,
      (answer) => parseYesNo(answer, slidevDefault),
    );
    return validateAnswers({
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
    });
  } finally {
    prompter.close();
  }
}

function buildConfig(answers: InitAnswers, repoRoot: string): SpecDojoConfig {
  const project: SpecDojoProjectConfig = {
    base_path: `docs/ja/projects/${answers.projectId}`,
    ...(answers.catalog ? { catalog_path: "010-deliverables-catalog" } : {}),
    members_path: "030-project-management/pm-members.yaml",
    ...(answers.register ? { project_register_path: "controls/project-register" } : {}),
    project_context: ["prj-overview"],
    run: {
      ...(answers.exec ? { exec_defaults: ".specdojo/exec-defaults.yaml" } : {}),
      worktree_base: defaultWorktreeBase(repoRoot),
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
): boolean {
  const path = join(repoRoot, relPath);
  if (existsSync(path)) {
    process.stdout.write(`Skipped (already exists): ${relPath}\n`);
    return false;
  }
  if (dryRun) {
    process.stdout.write(`[dry-run] would write: ${relPath}\n`);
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
  process.stdout.write(`Created: ${relPath}\n`);
  return true;
}

function humanRoster(answers: InitAnswers, t: InitTranslator): string {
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
          roles: [],
          type: "human",
          persona: "final-decision-maker",
          scheduler_strategy: "critical-first",
        },
      ],
    },
    { lineWidth: 120, noRefs: true },
  );
}

function loadInitTemplate(packageRoot: string, filename: string): Record<string, unknown> {
  return load(readFileSync(join(packageRoot, "templates", filename), "utf8")) as Record<
    string,
    unknown
  >;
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

function selectParentValidations(repoRoot: string, configured: unknown): string[] {
  const scripts = readPackageScripts(repoRoot);
  const candidates = Array.isArray(configured)
    ? configured.filter((entry): entry is string => typeof entry === "string")
    : [];
  const selected: string[] = [];
  for (const id of candidates) {
    const script = PARENT_VALIDATION_SCRIPTS[id as keyof typeof PARENT_VALIDATION_SCRIPTS];
    if (script && Object.hasOwn(scripts, script)) {
      selected.push(id);
      process.stdout.write(`Included parent validation: ${id} (npm run ${script})\n`);
    } else {
      const reason = script
        ? `package.json script "${script}" was not found`
        : "validation ID is not supported by specdojo init";
      process.stdout.write(`Skipped parent validation: ${id} (${reason})\n`);
    }
  }
  if (selected.length === 0) {
    process.stdout.write(
      "Omitted pipeline.parent_validations: no supported npm scripts were found in package.json.\n",
    );
  }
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
  packageRoot: string,
  providers: InitProvider[],
  dryRun: boolean,
): ExecAgentNames {
  const memberTemplate = loadInitTemplate(packageRoot, "init-agent-members.yaml") as {
    version: number;
    members: ProjectMember[];
    aliases?: AgentAlias[];
  };
  const defaultsTemplate = loadInitTemplate(packageRoot, "init-exec-defaults.yaml") as {
    providers: Record<string, unknown>;
    [key: string]: unknown;
  };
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
  const parentValidations = selectParentValidations(repoRoot, configuredParentValidations);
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
    ".specdojo/agent-members.yaml",
    dump(
      { version: 1, members, ...(aliases.length > 0 ? { aliases } : {}) },
      { lineWidth: 120, noRefs: true },
    ),
    dryRun,
  );
  writeNewFile(
    repoRoot,
    ".specdojo/exec-defaults.yaml",
    dump({ ...configuredDefaults, providers: providerDefaults }, { lineWidth: 120, noRefs: true }),
    dryRun,
  );
  return {
    executor: pairs[0]!.executor,
    reporter: pairs[0]!.reporter,
  };
}

function scaffoldRegister(
  repoRoot: string,
  config: SpecDojoConfig,
  answers: InitAnswers,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  if (!answers.register) return;
  const basePath = config.projects[answers.projectId].base_path as string;
  const registerRel = join(basePath, "controls/project-register");
  const registerPath = join(repoRoot, registerRel);
  const paths: RegisterPaths = {
    projectId: answers.projectId,
    projectRegisterPath: registerPath,
    executionPath: join(repoRoot, basePath, "execution"),
    pjrIndexPath: join(registerPath, "pjr-index.md"),
    generatedPath: join(registerPath, "generated"),
    controlsGeneratedPath: join(repoRoot, basePath, "controls/generated"),
    registerDateTimeZone: "UTC",
    locale,
  };
  for (const view of generateDerivedViewFiles(paths, "all")) {
    writeNewFile(repoRoot, relative(repoRoot, view.path), view.content, dryRun);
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
  t: InitTranslator,
  locale: OutputLocale,
  dryRun: boolean,
): void {
  if (!answers.catalog) return;
  const project = config.projects[answers.projectId];
  const catalogRel = join(project.base_path as string, project.catalog_path as string);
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
  );
  const outcome = dryRun ? planned : runScaffold(scaffoldOptions);
  for (const path of outcome.written)
    process.stdout.write(
      `${dryRun ? "[dry-run] would write" : "Created"}: ${relative(repoRoot, path)}\n`,
    );
  for (const path of outcome.skipped)
    process.stdout.write(`Skipped (already exists): ${relative(repoRoot, path)}\n`);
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

/** 最初の `init`（project なし）の設定。言語はオプションで選んだときだけ書き、`config init` が引き継ぐ。 */
function buildBootstrapConfig(answers: InitAnswers): SpecDojoConfig {
  return {
    version: 1,
    ...(answers.kataLocale === DEFAULT_KATA_LOCALE ? {} : { kata_locale: answers.kataLocale }),
    ...(answers.outputLocale ? { output_locale: answers.outputLocale } : {}),
    projects: {},
  };
}

/** `config init` の答え。最初の設定にある型の言語は残し、そこから CLI の文の言語は推測しない。 */
async function collectBootstrapCompletion(
  options: InitOptions,
  existing: SpecDojoConfig | null,
  repoRoot: string,
  prompter: InitPrompter | undefined,
): Promise<InitAnswers> {
  const kept = isKataLocale(existing?.kata_locale) ? existing.kata_locale : undefined;
  const inherits = options.kataLocale === undefined && kept !== undefined;
  const { outputLocale, ...answers } = await collectInitAnswers(
    {
      ...options,
      ...(inherits ? { kataLocale: kept } : {}),
      nickname: options.nickname ?? readLocalUserNickname(repoRoot),
    },
    prompter,
    false,
    getOutputLocale(existing),
  );
  const derived = inherits && options.outputLocale === undefined;
  return outputLocale && !derived ? { ...answers, outputLocale } : answers;
}

export async function runInit(
  options: InitOptions,
  deps?: { prompter?: InitPrompter; completeBootstrap?: boolean },
): Promise<void> {
  const repoRoot = specdojoRootDir();
  if (resolve(repoRoot) === resolve(tmpdir())) {
    throw new Error("Refusing to initialize specdojo directly under temporary directory root.");
  }
  const packageRoot = specdojoPackageRootDir();
  const existingConfig = readConfigUnvalidated(repoRoot);
  const interactive = !options.yes && !options.project && !!process.stdin.isTTY && !process.env.CI;
  const prompter =
    deps?.prompter ??
    (interactive ? createInterface({ input: process.stdin, output: process.stdout }) : undefined);
  const completeBootstrap = !!deps?.completeBootstrap;
  const answers = completeBootstrap
    ? await collectBootstrapCompletion(options, existingConfig, repoRoot, prompter)
    : await collectInitAnswers(options, prompter, false, getOutputLocale(existingConfig));
  // 設定がすでにあるリポジトリでは、init が書く文書もその設定の言語にそろえる。設定を新しく書くときと、
  // `output_locale` の無い最初の設定を仕上げるときは、選んだ言語にする。
  const keepsExistingLocale =
    !!existingConfig && (!completeBootstrap || existingConfig.output_locale !== undefined);
  const locale = keepsExistingLocale
    ? getOutputLocale(existingConfig)
    : (answers.outputLocale ?? DEFAULT_OUTPUT_LOCALE);
  const t = initTranslator(locale);
  if (options.protectMain && !answers.lefthook) {
    throw new Error("--protect-main requires lefthook (--lefthook or answering yes)");
  }
  const config: SpecDojoConfig = answers.orchestratorOnly
    ? buildBootstrapConfig(answers)
    : buildConfig(answers, repoRoot);
  const dryRun = !!options.dryRun;

  const existing = completeBootstrap ? existingConfig : undefined;
  if (existing && Object.keys(existing.projects).length > 0) {
    throw new Error(
      "config init --project requires an unconfigured repository (projects must be empty)",
    );
  }
  const completingBootstrap = !!existing;
  if (completingBootstrap) {
    process.stdout.write(
      dryRun
        ? "[dry-run] would update: .specdojo/specdojo.config.json\n"
        : "Updated: .specdojo/specdojo.config.json\n",
    );
  }
  if (completingBootstrap && !dryRun) {
    // すでに選ばれている CLI の文の言語は上書きしない。
    const keptLocale =
      existing.output_locale === undefined ? {} : { output_locale: existing.output_locale };
    writeFileSync(
      join(repoRoot, ".specdojo/specdojo.config.json"),
      `${JSON.stringify({ ...existing, ...config, ...keptLocale }, null, 2)}\n`,
      "utf8",
    );
  }
  const wroteConfig =
    completingBootstrap ||
    writeNewFile(
      repoRoot,
      ".specdojo/specdojo.config.json",
      `${JSON.stringify(config, null, 2)}\n`,
      dryRun,
    );
  const gitignore = ensureGitignore(
    repoRoot,
    gitignorePatternsForLayouts(Object.values(config.projects).map(projectGitignoreLayout)),
    { dryRun, locale },
  );
  process.stdout.write(formatGitignoreReport(gitignore, dryRun));
  process.stdout.write(
    formatGitattributesReport(ensureGitattributes(repoRoot, { dryRun, locale }), dryRun),
  );
  if (!answers.orchestratorOnly) {
    writeNewFile(
      repoRoot,
      join(
        config.projects[answers.projectId].base_path as string,
        "030-project-management/pm-members.yaml",
      ),
      humanRoster(answers, t),
      dryRun,
    );
    scaffoldRegister(repoRoot, config, answers, locale, dryRun);
  } else if (wroteConfig) {
    if (dryRun) {
      process.stdout.write(`[dry-run] would write: ${LOCAL_CONFIG_RELATIVE_PATH}\n`);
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
    });
  }
  const execAgents = answers.exec
    ? writeExecConfiguration(repoRoot, packageRoot, answers.providers, dryRun)
    : undefined;
  if (!answers.orchestratorOnly) {
    scaffoldCatalog(repoRoot, packageRoot, config, answers, t, locale, dryRun);
  }
  if (answers.devcontainer) {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      workspaceName: options.workspaceName,
      // The value written above, so --dry-run (which does not write the config) agrees. An
      // existing config is kept, and the scaffold reads worktree_base from it.
      ...(wroteConfig
        ? { worktreeBase: config.projects[answers.projectId]?.run?.worktree_base }
        : {}),
      preset: answers.devcontainerPreset,
      providers: answers.providers,
      editors: [],
      ollama: false,
      cron: false,
      tmux: answers.tmux,
      force: false,
      dryRun,
      locale,
    });
    if (answers.tmux) await runDevcontainerHostScript({ packageRoot, repoRoot, dryRun });
  } else if (answers.tmux) {
    await writeLocalTmuxScript({ packageRoot, repoRoot, dryRun });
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
    });
  }
  if (options.githubActions) {
    await runGithubActionsScaffold({ packageRoot, repoRoot, config, force: false, dryRun });
  }
  if (answers.slidev) {
    await runSlidevScaffold({ repoRoot, dryRun });
  }
  if (!answers.lefthook && !answers.slidev) ensureMarkdownlintConfig(repoRoot, dryRun);

  const firstProvider = answers.providers[0];
  const script =
    firstProvider === "claude"
      ? "orch:opus"
      : firstProvider === "codex"
        ? "orch:sol"
        : firstProvider === "antigravity"
          ? "orch:agy"
          : `orch:${firstProvider}`;
  if (answers.orchestratorOnly) {
    process.stdout.write(
      `Next steps:\n  1. Run npm run ${script}.\n  2. The orchestrator starts configuration from stage 0 of orchestrator brief (project ID and name, then other settings as needed).\n`,
    );
    return;
  }
  process.stdout.write(
    "Next steps:\n" +
      (firstProvider
        ? `  1. Run npm run ${script} and create the first register item.\n`
        : "  1. Create the first register item.\n") +
      (execAgents
        ? `  2. To run an item without the orchestrator: npx specdojo exec run --register <id> --executor-by ${execAgents.executor} --reporter-by ${execAgents.reporter}\n`
        : "") +
      `  ${execAgents ? "3" : "2"}. Review and commit the files created by specdojo init.\n` +
      (answers.catalog
        ? ""
        : "When deliverables are ready, configure catalog_path in .specdojo/specdojo.config.json and run npx specdojo catalog scaffold (see docs/ja/specdojo/guides/quick-start-guide.md).\n") +
      "Environment:\n" +
      environmentNextSteps(
        { devcontainer: answers.devcontainer, tmux: answers.tmux },
        detectHostOs(),
      )
        .map((step) => `  - ${step}\n`)
        .join(""),
  );
}

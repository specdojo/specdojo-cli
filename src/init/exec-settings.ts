// agent の実行の設定（名簿と起動の設定）を置く処理と、後から provider・親の検証を足す処理。
//
// 新しく作るときは全 provider の agent と起動の設定を書き、仕事の割り当て（`routing`）と自動の選択
// （`auto_select_providers`）だけを、選んだ provider に限る。すでにあるファイルには足りない分だけを足す。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  autoSelectProviders,
  execSettingsPaths,
  type ExecSettingsPaths,
} from "../shared/exec-settings-files.js";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { AgentAlias, ProjectMember, SpecDojoConfig } from "../shared/specdojo-config.js";
import { addToYamlText, applyYamlAdditions, type YamlAddition } from "../shared/yaml-additions.js";
import { dump, load } from "../shared/yaml.js";
import { initTranslator, type InitTranslator } from "./messages/index.js";
import { writeNewFile } from "./project-files.js";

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

const AUTO_SELECT_COMMENT =
  "# Providers that automatic selection may use. Agents of other providers run only when named.\n" +
  "# To add one: npx specdojo config scaffold --provider <name>\n";

export type ExecAgentNames = { executor: string; reporter: string };

type AgentRoster = { version: number; members: ProjectMember[]; aliases?: AgentAlias[] };
type RouteAction = "stop" | "wait" | "fallback";
type Route = Record<string, unknown>;
type ExecDefaults = {
  auto_select_providers?: string[];
  routing?: Record<string, Route>;
  pipeline?: { parent_validations?: unknown; [key: string]: unknown };
  providers?: Record<string, unknown>;
  [key: string]: unknown;
};
type AgentPair = ExecAgentNames & { hardExecutor: string };

export type ExecSettingsOptions = {
  repoRoot: string;
  packageRoot: string;
  config: SpecDojoConfig | null;
  projectId?: string;
  locale: OutputLocale;
  dryRun: boolean;
};

function loadTemplate<T>(packageRoot: string, filename: string): T {
  return load(readFileSync(join(packageRoot, "templates", filename), "utf8")) as T;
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

// 次の手順の案内と割り当てには、利用者が見慣れた別名を優先して示す（実体の名前でも同じ member が動く）。
function preferredAgentName(member: ProjectMember, aliases: AgentAlias[]): string {
  return aliases.find((alias) => alias.alias_of === member.nickname)?.nickname ?? member.nickname;
}

/** provider の使える agent のうち、割り当てに使う通常の executor・reporter と、expert の executor。 */
function assignableMembers(roster: AgentRoster, provider: string) {
  const members = roster.members.filter(
    (member) => member.provider === provider && member.disabled !== true,
  );
  const editors = members.filter(
    (member) => member.stage_role === "executor" && member.mode === "edit",
  );
  const isNormal = (member: ProjectMember): boolean =>
    member.proficiency !== "expert" && member.proficiency !== "frontier";
  return {
    executor: editors.find(isNormal),
    expert: editors.find((member) => member.proficiency === "expert"),
    reporter: members.find((member) => member.stage_role === "reporter" && isNormal(member)),
  };
}

/**
 * normal の段（medium・easy と全 reporter）と expert の段（hard）の agent。expert の段がない provider
 * （opencode など）は hard も normal の段を使う。executor か reporter がいなければ undefined。
 */
function agentPair(roster: AgentRoster, provider: string): AgentPair | undefined {
  const { executor, expert, reporter } = assignableMembers(roster, provider);
  const aliases = roster.aliases ?? [];
  if (!executor || !reporter) return undefined;
  const normalExecutor = preferredAgentName(executor, aliases);
  return {
    executor: normalExecutor,
    hardExecutor: expert ? preferredAgentName(expert, aliases) : normalExecutor,
    reporter: preferredAgentName(reporter, aliases),
  };
}

/** 通常の executor か reporter がいない provider を、割り当てに入らなかったことと直し方とともに示す。 */
function reportMissingAgents(
  roster: AgentRoster,
  providers: readonly string[],
  paths: ExecSettingsPaths,
  keepsRouting: boolean,
  t: InitTranslator,
): void {
  for (const provider of providers) {
    const { executor, reporter } = assignableMembers(roster, provider);
    const missing = [...(executor ? [] : ["executor"]), ...(reporter ? [] : ["reporter"])];
    if (missing.length === 0) continue;
    const places = { provider, roster: paths.roster, defaults: paths.defaults };
    const key = keepsRouting ? "execSettings.agentsMissingKept" : "execSettings.agentsMissing";
    process.stdout.write(
      `${t(key, { ...places, missing: missing.join(", ") })}\n` +
        `${t("execSettings.agentsMissingFix", places)}\n`,
    );
  }
}

const executorFor = (pair: AgentPair, difficulty: string): string =>
  difficulty === "hard" ? pair.hardExecutor : pair.executor;

/** 難しさごとの割り当て。provider を複数選んだときは、次の provider を代わりにも使う。 */
function buildRouting(pairs: AgentPair[]): Record<string, Route> {
  const route = (difficulty: string, pairIndex: number, action: RouteAction): Route => {
    const index = Math.min(pairIndex, pairs.length - 1);
    const pair = pairs[index]!;
    const fallback = pairs.length > 1 ? pairs[(index + 1) % pairs.length] : undefined;
    return {
      executor_by: executorFor(pair, difficulty),
      reporter_by: pair.reporter,
      on_rate_limit: action === "fallback" && !fallback ? "stop" : action,
      ...(fallback
        ? {
            fallback_executor_by: executorFor(fallback, difficulty),
            fallback_reporter_by: fallback.reporter,
          }
        : {}),
    };
  };
  return {
    hard: route("hard", 0, "wait"),
    medium: route("medium", 1, "fallback"),
    easy: route("easy", 2, "fallback"),
  };
}

function newExecDefaults(
  template: ExecDefaults,
  roster: AgentRoster,
  providers: readonly string[],
  parentValidations: string[],
): string {
  const { providers: launch, routing: _routing, pipeline, run, ...rest } = template;
  const { parent_validations: _candidates, ...otherPipeline } = pipeline ?? {};
  const nextPipeline = {
    ...otherPipeline,
    ...(parentValidations.length > 0 ? { parent_validations: parentValidations } : {}),
  };
  const pairs = providers.flatMap((provider) => agentPair(roster, provider) ?? []);
  const text = dump(
    {
      ...(Object.keys(nextPipeline).length > 0 ? { pipeline: nextPipeline } : {}),
      run,
      auto_select_providers: [...providers],
      ...(pairs.length > 0 ? { routing: buildRouting(pairs) } : {}),
      ...rest,
      providers: launch,
    },
    { lineWidth: 120, noRefs: true },
  );
  return text.replace(/^auto_select_providers:/mu, (key) => AUTO_SELECT_COMMENT + key);
}

/** 名簿に足す分。その provider の agent が 1 人でもいれば、利用者の構成とみて足さない。 */
function rosterAdditions(
  roster: AgentRoster,
  template: AgentRoster,
  provider: string,
): YamlAddition[] {
  if (roster.members.some((member) => member.provider === provider)) return [];
  const taken = new Set(
    [...roster.members, ...(roster.aliases ?? [])].map((entry) => entry.nickname),
  );
  const members = template.members.filter(
    (member) => member.provider === provider && !taken.has(member.nickname),
  );
  const added = new Set(members.map((member) => member.nickname));
  const aliases = (template.aliases ?? []).filter(
    (alias) => added.has(alias.alias_of) && !taken.has(alias.nickname),
  );
  return [
    ...(members.length > 0 ? [{ path: ["members"], items: members }] : []),
    ...(aliases.length > 0 ? [{ path: ["aliases"], items: aliases }] : []),
  ];
}

/**
 * 起動の設定に足す分。すでに使っている provider では割り当てに触れない。新しく使う provider は、代わりの
 * 無い割り当てに代わりとして足し、書いてある値は変えない。
 */
function defaultsAdditions(
  defaults: ExecDefaults,
  template: ExecDefaults,
  roster: AgentRoster,
  provider: string,
  alreadyInRoster: boolean,
): YamlAddition[] {
  const additions: YamlAddition[] = [];
  // agent ごとの `command` で起動している名簿は、起動の設定が無くても足りている。
  const hasLaunch =
    defaults.providers?.[provider] !== undefined ||
    roster.members.some((member) => member.provider === provider && member.command);
  if (!hasLaunch) {
    additions.push({
      path: ["providers"],
      entries: { [provider]: template.providers![provider] },
    });
  }
  const selected = autoSelectProviders(defaults);
  if (selected ? selected.includes(provider) : alreadyInRoster && hasLaunch) return additions;
  if (selected) additions.push({ path: ["auto_select_providers"], items: [provider] });

  const pair = agentPair(roster, provider);
  if (!pair) return additions;
  const routes = Object.entries(defaults.routing ?? {});
  if (routes.length === 0) {
    // `--provider none` で始めた設定だけは割り当てが無いため、ここで初めて作る。
    if (selected?.length === 0) {
      additions.push({ path: ["routing"], entries: buildRouting([pair]) });
    }
    return additions;
  }
  for (const [difficulty, route] of routes) {
    if (route.fallback_executor_by !== undefined || route.fallback_reporter_by !== undefined) {
      continue;
    }
    additions.push({
      path: ["routing", difficulty],
      entries: {
        fallback_executor_by: executorFor(pair, difficulty),
        fallback_reporter_by: pair.reporter,
      },
    });
  }
  return additions;
}

type FileEdit<T> = { path: string; source: string; value: T; additions: YamlAddition[] };

function openFile<T>(repoRoot: string, path: string): FileEdit<T> {
  const source = readFileSync(join(repoRoot, path), "utf8");
  try {
    const value = load(source);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("expected a mapping");
    }
    return { path, source, value: value as T, additions: [] };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${path}: ${reason}`, { cause: error });
  }
}

function stage<T>(edit: FileEdit<T>, additions: YamlAddition[]): void {
  edit.value = applyYamlAdditions(edit.value, additions) as T;
  edit.additions.push(...additions);
}

function render<T>(edit: FileEdit<T>, t: InitTranslator): string {
  try {
    return addToYamlText(edit.source, edit.additions);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const snippet = edit.additions
      .map((addition) => {
        const value = "items" in addition ? addition.items : addition.entries;
        return `# ${addition.path.join(".")}\n${dump(value, { lineWidth: 120, noRefs: true })}`;
      })
      .join("");
    throw new Error(t("execSettings.cannotEdit", { path: edit.path, reason, snippet }), {
      cause: error,
    });
  }
}

/** 足した結果を書く。どれか 1 つでも差し込めなければ、何も書く前に止める。 */
function commitEdits(edits: Array<FileEdit<unknown>>, options: ExecSettingsOptions): boolean {
  const t = initTranslator(options.locale);
  const shared = sharedTranslator(options.locale);
  const rendered = edits.map((edit) => ({ edit, text: render(edit, t) }));
  for (const { edit, text } of rendered) {
    if (edit.additions.length === 0) {
      process.stdout.write(`${shared("scaffold.skipped", { path: edit.path })}\n`);
      continue;
    }
    if (!options.dryRun) writeFileSync(join(options.repoRoot, edit.path), text, "utf8");
    const key = options.dryRun ? "scaffold.wouldUpdate" : "scaffold.updated";
    const places = [...new Set(edit.additions.map(({ path }) => path.join(".")))].join(", ");
    process.stdout.write(
      `${shared(key, { path: edit.path })} ${t("execSettings.added", { places })}\n`,
    );
  }
  return edits.some((edit) => edit.additions.length > 0);
}

export function execSettingsState(
  repoRoot: string,
  config: SpecDojoConfig | null,
  projectId?: string,
): ExecSettingsPaths & { rosterExists: boolean; defaultsExists: boolean } {
  const paths = execSettingsPaths(repoRoot, config, projectId);
  return {
    ...paths,
    rosterExists: existsSync(join(repoRoot, paths.roster)),
    defaultsExists: existsSync(join(repoRoot, paths.defaults)),
  };
}

function planExecSettings(providers: readonly string[], options: ExecSettingsOptions) {
  const { repoRoot, packageRoot } = options;
  const state = execSettingsState(repoRoot, options.config, options.projectId);
  const rosterTemplate = loadTemplate<AgentRoster>(packageRoot, "init-agent-members.yaml");
  const defaultsTemplate = loadTemplate<ExecDefaults>(packageRoot, "init-exec-defaults.yaml");
  const rosterEdit = state.rosterExists ? openFile<AgentRoster>(repoRoot, state.roster) : undefined;
  const defaultsEdit = state.defaultsExists
    ? openFile<ExecDefaults>(repoRoot, state.defaults)
    : undefined;
  if (rosterEdit) rosterEdit.value.members ??= [];

  for (const provider of providers) {
    const inRoster =
      !rosterEdit || rosterEdit.value.members.some((member) => member.provider === provider);
    if (rosterEdit) {
      stage(rosterEdit, rosterAdditions(rosterEdit.value, rosterTemplate, provider));
    }
    if (defaultsEdit) {
      const roster = rosterEdit?.value ?? rosterTemplate;
      const defaults = defaultsEdit.value;
      stage(
        defaultsEdit,
        defaultsAdditions(defaults, defaultsTemplate, roster, provider, inRoster),
      );
    }
  }
  const edits = [rosterEdit, defaultsEdit].filter((edit) => edit !== undefined);
  return {
    state,
    rosterTemplate,
    defaultsTemplate,
    rosterEdit,
    defaultsEdit,
    edits: edits as Array<FileEdit<unknown>>,
  };
}

/** すでにある名簿と起動の設定に足せるかを、`init` が何かを書く前に確かめる。足せなければ投げる。 */
export function assertExecSettingsEditable(
  providers: readonly string[],
  options: ExecSettingsOptions,
): void {
  const t = initTranslator(options.locale);
  for (const edit of planExecSettings(providers, options).edits) render(edit, t);
}

/**
 * 名簿と起動の設定をそろえる。無いファイルは全 provider の分を作り、あるファイルには選んだ provider の
 * 足りない分だけを足す。割り当てに要る agent がいない provider は、止めずに画面へ示す。案内に使う agent の
 * 名前（最初に選んだ provider のもの）を返す。
 */
export function writeExecSettings(
  providers: readonly string[],
  options: ExecSettingsOptions,
): ExecAgentNames | undefined {
  const { repoRoot, locale, dryRun } = options;
  const { state, rosterTemplate, defaultsTemplate, rosterEdit, defaultsEdit, edits } =
    planExecSettings(providers, options);
  const roster = rosterEdit?.value ?? rosterTemplate;

  const changed = commitEdits(edits, options);
  if (!rosterEdit) {
    const content = dump(rosterTemplate, { lineWidth: 120, noRefs: true });
    writeNewFile(repoRoot, state.roster, content, dryRun, locale);
  }
  if (!defaultsEdit) {
    const t = initTranslator(locale);
    const candidates = defaultsTemplate.pipeline?.parent_validations;
    const validations = selectParentValidations(repoRoot, candidates, t);
    const content = newExecDefaults(defaultsTemplate, roster, providers, validations);
    writeNewFile(repoRoot, state.defaults, content, dryRun, locale);
  } else if (changed) {
    process.stdout.write(
      `${initTranslator(locale)("execSettings.routingKept", { path: state.defaults })}\n`,
    );
  }
  reportMissingAgents(roster, providers, state, !!defaultsEdit, initTranslator(locale));
  return providers[0] ? agentPair(roster, providers[0]) : undefined;
}

/**
 * package.json に後から足した検査の script を、親の検証に足す。すでにある指定は、対象のリポジトリや
 * 実行の条件を含めて変えない。
 */
export function addParentValidations(options: ExecSettingsOptions): void {
  const { repoRoot, packageRoot, locale } = options;
  const t = initTranslator(locale);
  const state = execSettingsState(repoRoot, options.config, options.projectId);
  if (!state.defaultsExists) {
    throw new Error(t("execSettings.defaultsMissing", { path: state.defaults }));
  }
  const edit = openFile<ExecDefaults>(repoRoot, state.defaults);
  const current = edit.value.pipeline?.parent_validations;
  const configured = new Set(
    (Array.isArray(current) ? (current as unknown[]) : []).flatMap((entry) => {
      if (typeof entry === "string") return [entry];
      const { id, repo } = (entry ?? {}) as { id?: string; repo?: string };
      return id && (repo === undefined || repo === "project") ? [id] : [];
    }),
  );
  const template = loadTemplate<ExecDefaults>(packageRoot, "init-exec-defaults.yaml");
  const candidates = (template.pipeline?.parent_validations as string[]).filter(
    (id) => !configured.has(id),
  );
  const items = candidates.length > 0 ? selectParentValidations(repoRoot, candidates, t) : [];
  if (items.length > 0) stage(edit, [{ path: ["pipeline", "parent_validations"], items }]);
  commitEdits([edit], options);
}

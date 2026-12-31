// `init --exec` を流し直したときに、すでにある agent の名簿と実行の設定へ、選んだ provider の足りない分を足す。
//
// 名前で比べ、すでにあるものは変えない。どちらかのファイルに足せなければ、`init` が何かを書く前に止める。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { AgentAlias, ProjectMember, SpecDojoConfig } from "../shared/specdojo-config.js";
import {
  assertProtectedAgentMembersPath,
  DEFAULT_AGENT_MEMBERS_PATH,
} from "../shared/specdojo-members.js";
import {
  addToYamlText,
  applyYamlAdditions,
  isRecord,
  type YamlAddition,
} from "../shared/yaml-additions.js";
import { dump, load } from "../shared/yaml.js";
import { initTranslator } from "./messages/index.js";

const DEFAULT_EXEC_DEFAULTS_PATH = ".specdojo/exec-defaults.yaml";

export type AgentRosterTemplate = {
  version: number;
  members: ProjectMember[];
  aliases?: AgentAlias[];
};

export type ExecDefaultsTemplate = {
  providers: Record<string, unknown>;
  [key: string]: unknown;
};

type FileUpdate = { path: string; text: string; value: unknown; additions: YamlAddition[] };

export type ExecSettingsPlan = {
  rosterPath: string;
  defaultsPath: string;
  /** すでにあるファイルに足す内容。ファイルが無ければ undefined（新しく作る）。 */
  roster?: FileUpdate;
  defaults?: FileUpdate;
};

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function rosterAdditions(
  current: Record<string, unknown>,
  template: AgentRosterTemplate,
  providers: ReadonlySet<string>,
): YamlAddition[] {
  const existing = records(current.members);
  const taken = new Set(
    [...existing, ...records(current.aliases)].map((entry) => String(entry.nickname)),
  );
  const ofProviders = template.members.filter((member) => providers.has(member.provider ?? ""));
  const members = ofProviders.filter((member) => !taken.has(member.nickname));
  // 別名は、向き先が同じ provider の動かせる agent のときだけ足す（そうでない別名は名簿の検証で止まる）。
  const isUsableTarget = (nickname: string): boolean => {
    const wanted = ofProviders.find((member) => member.nickname === nickname);
    if (!wanted) return false;
    const actual = existing.find((member) => member.nickname === nickname);
    if (!actual) return members.includes(wanted);
    return actual.provider === wanted.provider && actual.disabled !== true;
  };
  const aliases = (template.aliases ?? []).filter(
    (alias) => !taken.has(alias.nickname) && isUsableTarget(alias.alias_of),
  );
  return [
    ...(members.length > 0 ? [{ path: ["members"], items: members }] : []),
    ...(aliases.length > 0 ? [{ path: ["aliases"], items: aliases }] : []),
  ];
}

function defaultsAdditions(
  current: Record<string, unknown>,
  template: ExecDefaultsTemplate,
  providers: ReadonlySet<string>,
): YamlAddition[] {
  const existing = isRecord(current.providers) ? current.providers : {};
  const entries = Object.fromEntries(
    Object.entries(template.providers).filter(
      ([provider]) => providers.has(provider) && !Object.hasOwn(existing, provider),
    ),
  );
  return Object.keys(entries).length > 0 ? [{ path: ["providers"], entries }] : [];
}

function planFile(
  repoRoot: string,
  path: string,
  locale: OutputLocale,
  additionsFor: (current: Record<string, unknown>) => YamlAddition[],
): FileUpdate | undefined {
  const fullPath = resolve(repoRoot, path);
  if (!existsSync(fullPath)) return undefined;
  // 読めないファイルでは何が足りないか分からないため、手で足す内容として全部を示す。
  let additions = additionsFor({});
  try {
    const source = readFileSync(fullPath, "utf8");
    const current = load(source);
    if (!isRecord(current)) throw new Error("expected a mapping");
    additions = additionsFor(current);
    const text = addToYamlText(source, additions);
    return { path, text, value: applyYamlAdditions(current, additions), additions };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const snippet = dump(applyYamlAdditions({}, additions), { lineWidth: 120, noRefs: true });
    throw new Error(
      initTranslator(locale)("execSettings.cannotUpdate", { path, reason, snippet }),
      { cause: error },
    );
  }
}

/** 足す内容を決める。ファイルは変えない。YAML を読めない、または足せないときは投げる。 */
export function planExecSettings(options: {
  repoRoot: string;
  config: SpecDojoConfig;
  projectId: string;
  providers: readonly string[];
  rosterTemplate: AgentRosterTemplate;
  defaultsTemplate: ExecDefaultsTemplate;
  locale: OutputLocale;
}): ExecSettingsPlan {
  const { repoRoot, config, rosterTemplate, defaultsTemplate, locale } = options;
  const providers = new Set(options.providers);
  const rosterPath = config.agent_members_path?.trim() || DEFAULT_AGENT_MEMBERS_PATH;
  assertProtectedAgentMembersPath(rosterPath, ".specdojo/specdojo.config.json");
  const run = config.projects[options.projectId]?.run;
  const configured = run?.exec_defaults?.trim() || run?.agent_config?.trim();
  const defaultsPath = configured
    ? relative(repoRoot, resolve(repoRoot, configured)).replaceAll("\\", "/")
    : DEFAULT_EXEC_DEFAULTS_PATH;
  return {
    rosterPath,
    defaultsPath,
    roster: planFile(repoRoot, rosterPath, locale, (current) =>
      rosterAdditions(current, rosterTemplate, providers),
    ),
    defaults: planFile(repoRoot, defaultsPath, locale, (current) =>
      defaultsAdditions(current, defaultsTemplate, providers),
    ),
  };
}

/** 足した結果を書き、足したものの名前を示す。ファイルに足すものがあれば true を返す。 */
export function applyFileUpdate(
  repoRoot: string,
  update: FileUpdate,
  locale: OutputLocale,
  dryRun: boolean,
): boolean {
  const shared = sharedTranslator(locale);
  const { path, additions } = update;
  if (additions.length === 0) {
    process.stdout.write(`${shared("scaffold.skipped", { path })}\n`);
    return false;
  }
  if (!dryRun) writeFileSync(resolve(repoRoot, path), update.text, "utf8");
  process.stdout.write(
    `${shared(dryRun ? "scaffold.wouldUpdate" : "scaffold.updated", { path })}\n`,
  );
  for (const addition of additions) {
    const names =
      "items" in addition
        ? records(addition.items).map((item) => String(item.nickname))
        : Object.keys(addition.entries);
    process.stdout.write(`  + ${addition.path.join(".")}: ${names.join(", ")}\n`);
  }
  return true;
}

/** 足した後の名簿で、この名前の agent を起動できるか。名簿を新しく作るときは必ず起動できる。 */
export function isUsableAgent(plan: ExecSettingsPlan, nickname: string): boolean {
  if (!plan.roster) return true;
  const roster = plan.roster.value as Record<string, unknown>;
  const members = records(roster.members);
  const aliases = new Map(
    records(roster.aliases).map((alias) => [String(alias.nickname), String(alias.alias_of)]),
  );
  const seen = new Set<string>();
  let current = nickname;
  while (aliases.has(current) && !seen.has(current)) {
    seen.add(current);
    current = aliases.get(current)!;
  }
  return members.some((member) => member.nickname === current && member.disabled !== true);
}

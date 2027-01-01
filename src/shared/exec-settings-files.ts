// agent の名簿と起動の設定（`agent-members.yaml`・`exec-defaults.yaml`）の置き場と、使う provider の選択。
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { readConfigUnvalidated, type SpecDojoConfig } from "./specdojo-config.js";
import { assertProtectedAgentMembersPath, DEFAULT_AGENT_MEMBERS_PATH } from "./specdojo-members.js";
import { load } from "./yaml.js";

/** `run.exec_defaults` を省いたときの置き場（リポジトリのルートからの相対）。 */
export const DEFAULT_EXEC_DEFAULTS_PATH = ".specdojo/exec-defaults.yaml";

export type ExecSettingsPaths = { roster: string; defaults: string };

/**
 * 2 つのファイルの、ルートからの相対パス。project を指定しなければ、設定の最初の project が指す
 * `exec_defaults` を使う。
 */
export function execSettingsPaths(
  repoRoot: string,
  config: SpecDojoConfig | null,
  projectId?: string,
): ExecSettingsPaths {
  const roster = config?.agent_members_path?.trim() || DEFAULT_AGENT_MEMBERS_PATH;
  assertProtectedAgentMembersPath(roster, ".specdojo/specdojo.config.json");
  const projects = config?.projects ?? {};
  const run = (projectId ? projects[projectId] : Object.values(projects)[0])?.run;
  const configured = run?.exec_defaults?.trim() || run?.agent_config?.trim();
  const defaults = configured
    ? relative(repoRoot, resolve(repoRoot, configured)).replaceAll("\\", "/")
    : DEFAULT_EXEC_DEFAULTS_PATH;
  return { roster, defaults };
}

/** agent で実行するのに要る 2 つのファイルのうち、無いもの（ルートからの相対パス）。 */
export function missingExecSettings(
  repoRoot: string,
  config: SpecDojoConfig | null,
  projectId?: string,
): string[] {
  const { roster, defaults } = execSettingsPaths(repoRoot, config, projectId);
  return [defaults, roster].filter((path) => !existsSync(resolve(repoRoot, path)));
}

/** 足りない実行の設定を用意するコマンド。provider は利用者が選ぶ。 */
export function prepareExecSettingsCommand(projectId: string): string {
  return `npx specdojo init --exec --provider <name> --project ${projectId}`;
}

/** 自動で選ぶ provider の一覧。設定に無い、または一覧でなければ undefined（すべての provider が対象）。 */
export function autoSelectProviders(defaults: unknown): string[] | undefined {
  const value = (defaults as { auto_select_providers?: unknown } | null | undefined)
    ?.auto_select_providers;
  return Array.isArray(value) ? value.map(String) : undefined;
}

/**
 * この provider を仕事の割り当てに使っていないか。`auto_select_providers` があればそれで決め、無い
 * 今までの形では、名簿に agent がいるかで決める。設定のファイルがそろっていなければ false。
 */
export function isProviderUnselected(repoRoot: string, provider: string): boolean {
  try {
    const paths = execSettingsPaths(repoRoot, readConfigUnvalidated(repoRoot));
    const files = [paths.defaults, paths.roster].map((path) => resolve(repoRoot, path));
    if (!files.every((path) => existsSync(path))) return false;
    const [defaults, roster] = files.map((path) => load(readFileSync(path, "utf8")));
    const selected = autoSelectProviders(defaults);
    if (selected) return !selected.includes(provider);
    const members = (roster as { members?: Array<{ provider?: string }> } | null)?.members ?? [];
    return !members.some((member) => member.provider === provider);
  } catch {
    return false;
  }
}

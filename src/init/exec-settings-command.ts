// `config scaffold` から呼ぶ、agent の実行の設定への追加。画面の文は `config scaffold` のほかの行と同じ英語。
import { DEFAULT_SCAFFOLD_LOCALE } from "../shared/messages/index.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import {
  readConfigUnvalidated,
  selectConfigProjectId,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import {
  addParentValidations,
  execSettingsState,
  writeExecSettings,
  type ExecSettingsOptions,
} from "./exec-settings.js";

function settingsOptions(dryRun: boolean): ExecSettingsOptions {
  const repoRoot = specdojoRootDir();
  const config = readConfigUnvalidated(repoRoot);
  const hasProject = !!config && Object.keys(config.projects).length > 0;
  return {
    repoRoot,
    packageRoot: specdojoPackageRootDir(),
    config,
    projectId: hasProject ? selectConfigProjectId(config, undefined, repoRoot) : undefined,
    locale: DEFAULT_SCAFFOLD_LOCALE,
    dryRun,
  };
}

/**
 * 名簿と起動の設定がそろっているリポジトリで、provider を仕事の割り当てに加える。そろっていなければ
 * 何も作らずに false を返す（作るのは `init --exec`）。
 */
export function addProviderToConfig(provider: string, { dryRun }: { dryRun: boolean }): boolean {
  const options = settingsOptions(dryRun);
  const state = execSettingsState(options.repoRoot, options.config, options.projectId);
  if (!state.rosterExists || !state.defaultsExists) return false;
  writeExecSettings([provider], options);
  return true;
}

export function addParentValidationsToConfig({ dryRun }: { dryRun: boolean }): void {
  addParentValidations(settingsOptions(dryRun));
}

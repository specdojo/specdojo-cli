import { DEVCONTAINER_TMUX_SCRIPT, writeHostScript } from "../shared/host-scripts.js";
import type { OutputLocale } from "../shared/output-locale.js";

export interface RunDevcontainerHostScriptOptions {
  packageRoot: string;
  repoRoot: string;
  /**
   * `init` は再実行で手直しを失わないよう true を渡す。`devcontainer host-script` はスクリプトを
   * 新しくするためのコマンドなので、既定では書き換える。
   */
  keepExisting?: boolean;
  dryRun?: boolean;
  locale?: OutputLocale;
}

export async function runDevcontainerHostScript(
  opts: RunDevcontainerHostScriptOptions,
): Promise<void> {
  await writeHostScript(DEVCONTAINER_TMUX_SCRIPT, {
    ...opts,
    keepExisting: opts.keepExisting ?? false,
  });
}

// `.specdojo/host/` へ配る tmux のスクリプト。init と `devcontainer host-script` が書き、update と
// doctor が同じ原本と比べる。

import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DISTRIBUTED_FILES_PATH,
  packageVersionAt,
  recordMatchingDistributedFiles,
} from "./distributed-files.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

export const LOCAL_TMUX_SCRIPT = ".specdojo/host/local-tmux.sh";
export const DEVCONTAINER_TMUX_SCRIPT = ".specdojo/host/devcontainer-tmux.sh";

/** 配る先のパスと、パッケージの `templates/` からの原本のパス。 */
export const HOST_SCRIPT_TEMPLATES = {
  [DEVCONTAINER_TMUX_SCRIPT]: "devcontainer/remote-host/devcontainer-tmux.sh",
  [LOCAL_TMUX_SCRIPT]: "host/local-tmux.sh",
} as const;

export type HostScriptPath = keyof typeof HOST_SCRIPT_TEMPLATES;

export function hostScriptTemplatePath(packageRoot: string, relPath: HostScriptPath): string {
  return path.join(packageRoot, "templates", ...HOST_SCRIPT_TEMPLATES[relPath].split("/"));
}

export async function writeHostScript(
  relPath: HostScriptPath,
  opts: {
    packageRoot: string;
    repoRoot: string;
    /** true なら、すでにあるスクリプトを書き換えない。 */
    keepExisting: boolean;
    dryRun?: boolean;
    /** Language of the screen text. */
    locale?: OutputLocale;
  },
): Promise<void> {
  const t = sharedTranslator(opts.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  const sourcePath = hostScriptTemplatePath(opts.packageRoot, relPath);
  if (!existsSync(sourcePath)) throw new Error(`Host script template not found: ${sourcePath}`);
  const destination = path.join(opts.repoRoot, ...relPath.split("/"));
  const kept = opts.keepExisting && existsSync(destination);
  if (opts.dryRun) {
    const key = kept ? "scaffold.wouldSkip" : "scaffold.wouldWrite";
    process.stdout.write(`${t(key, { path: relPath })}\n`);
    return;
  }
  if (!kept) {
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, await readFile(sourcePath, "utf8"), "utf8");
    await chmod(destination, 0o755);
  }
  process.stdout.write(`${t(kept ? "scaffold.skipped" : "scaffold.written", { path: relPath })}\n`);
  const recorded = await recordMatchingDistributedFiles(
    opts.repoRoot,
    [{ relPath, sourcePath }],
    packageVersionAt(opts.packageRoot),
  );
  if (recorded) {
    process.stdout.write(`${t("scaffold.recorded", { path: DISTRIBUTED_FILES_PATH })}\n`);
  }
}

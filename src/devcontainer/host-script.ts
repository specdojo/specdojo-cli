import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";

export interface RunDevcontainerHostScriptOptions {
  packageRoot: string;
  repoRoot: string;
  dryRun?: boolean;
  locale?: OutputLocale;
}

export async function runDevcontainerHostScript(
  opts: RunDevcontainerHostScriptOptions,
): Promise<void> {
  const { packageRoot, repoRoot, dryRun } = opts;
  const t = sharedTranslator(opts.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  const relPath = ".specdojo/host/devcontainer-tmux.sh";
  const templatePath = path.join(
    packageRoot,
    "templates",
    "devcontainer",
    "remote-host",
    "devcontainer-tmux.sh",
  );

  if (!existsSync(templatePath)) {
    throw new Error(`Host script template not found: ${templatePath}`);
  }

  const hostScriptContent = await readFile(templatePath, "utf8");
  const hostDir = path.join(repoRoot, ".specdojo", "host");
  const destPath = path.join(hostDir, "devcontainer-tmux.sh");

  if (dryRun) {
    process.stdout.write(`${t("scaffold.wouldWrite", { path: relPath })}\n`);
    return;
  }

  await mkdir(hostDir, { recursive: true });
  await writeFile(destPath, hostScriptContent, "utf8");
  await chmod(destPath, 0o755);

  process.stdout.write(`${t("scaffold.written", { path: relPath })}\n`);
}

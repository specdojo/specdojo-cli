// `specdojo init` の使う環境のパターン（PJR-7EZR）。
//
// Dev Container か手元（macOS・WSL・Linux）かと、tmux でセッションを保つかの組み合わせで、
// 作るスクリプトと最後に出す次の手順を決める。init.ts は対話と書き出しの順だけを受け持つ。

import { existsSync, readFileSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { docsSiteUrl } from "../shared/docs-site.js";
import type { KataLocale } from "../shared/kata-locale.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { initTranslator } from "./messages/index.js";

export type HostOs = "macos" | "wsl" | "linux" | "windows" | "other";

export type EnvironmentPattern = {
  devcontainer: boolean;
  tmux: boolean;
};

export const LOCAL_TMUX_SCRIPT = ".specdojo/host/local-tmux.sh";
export const DEVCONTAINER_TMUX_SCRIPT = ".specdojo/host/devcontainer-tmux.sh";

/** WSL は Linux として動くため、/proc/version の "microsoft" で見分ける。 */
export function detectHostOs(
  platform: NodeJS.Platform = process.platform,
  procVersion: string | undefined = readProcVersion(),
): HostOs {
  if (platform === "darwin") return "macos";
  if (platform === "win32") return "windows";
  if (platform === "linux") return /microsoft/i.test(procVersion ?? "") ? "wsl" : "linux";
  return "other";
}

function readProcVersion(): string | undefined {
  try {
    return existsSync("/proc/version") ? readFileSync("/proc/version", "utf8") : undefined;
  } catch {
    return undefined;
  }
}

export function hostOsLabel(os: HostOs): string {
  switch (os) {
    case "macos":
      return "macOS";
    case "wsl":
      return "WSL";
    case "linux":
      return "Linux";
    case "windows":
      return "Windows";
    default:
      return "this machine";
  }
}

/** Dev Container の preset のうち、tmux を含むもの。 */
export function presetIncludesTmux(preset: string | undefined): boolean {
  return preset === "recommended" || preset === "full";
}

export async function writeLocalTmuxScript(opts: {
  packageRoot: string;
  repoRoot: string;
  dryRun?: boolean;
  /** Language of the screen text. */
  locale?: OutputLocale;
}): Promise<void> {
  const t = sharedTranslator(opts.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  const templatePath = path.join(opts.packageRoot, "templates", "host", "local-tmux.sh");
  if (!existsSync(templatePath)) {
    throw new Error(`Local tmux script template not found: ${templatePath}`);
  }
  if (opts.dryRun) {
    process.stdout.write(`${t("scaffold.wouldWrite", { path: LOCAL_TMUX_SCRIPT })}\n`);
    return;
  }
  const destination = path.join(opts.repoRoot, LOCAL_TMUX_SCRIPT);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, await readFile(templatePath, "utf8"), "utf8");
  await chmod(destination, 0o755);
  process.stdout.write(`${t("scaffold.written", { path: LOCAL_TMUX_SCRIPT })}\n`);
}

/** 選んだ環境のパターンだけの次の手順（番号なしの行）を返す。 */
export function environmentNextSteps(
  pattern: EnvironmentPattern,
  os: HostOs,
  locale: OutputLocale = DEFAULT_SCAFFOLD_LOCALE,
): string[] {
  const t = initTranslator(locale);
  const steps = [t("environment.doctor", { flags: doctorFlags(pattern) })];
  if (pattern.devcontainer) {
    steps.push(t("environment.devcontainer"));
    if (pattern.tmux) {
      steps.push(
        t("environment.remoteHost", {
          script: DEVCONTAINER_TMUX_SCRIPT,
          url: docsSiteUrl("guides/remote-host-development-guide", locale),
        }),
      );
    }
  } else {
    if (os === "wsl") steps.push(t("environment.wsl"));
    if (pattern.tmux) {
      steps.push(
        t("environment.localTmux", {
          os: os === "other" ? t("environment.thisMachine") : hostOsLabel(os),
          script: LOCAL_TMUX_SCRIPT,
        }),
      );
    }
  }
  return steps;
}

/** 端末の言語。`LC_ALL`・`LC_MESSAGES`・`LANG` の順に最初の空でない値を見て、日本語でなければ英語とする。 */
export function detectTerminalLanguage(env: NodeJS.ProcessEnv = process.env): KataLocale {
  const value = env.LC_ALL || env.LC_MESSAGES || env.LANG || "";
  return /^ja(?:[_.@-]|$)/iu.test(value) ? "ja" : "en";
}

function doctorFlags(pattern: EnvironmentPattern): string {
  return `${pattern.devcontainer ? " --devcontainer" : ""}${pattern.tmux ? " --tmux" : ""}`;
}

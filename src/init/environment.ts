// `specdojo init` の使う環境のパターン（PJR-7EZR）。
//
// Dev Container か手元（macOS・WSL・Linux）かと、tmux でセッションを保つかの組み合わせで、
// 作るスクリプトと最後に出す次の手順を決める。init.ts は対話と書き出しの順だけを受け持つ。

import { existsSync, readFileSync } from "node:fs";
import { docsSiteUrl } from "../shared/docs-site.js";
import {
  DEVCONTAINER_TMUX_SCRIPT,
  LOCAL_TMUX_SCRIPT,
  writeHostScript,
} from "../shared/host-scripts.js";
import type { KataLocale } from "../shared/kata-locale.js";
import { DEFAULT_SCAFFOLD_LOCALE } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { initTranslator } from "./messages/index.js";

export { DEVCONTAINER_TMUX_SCRIPT, LOCAL_TMUX_SCRIPT };

export type HostOs = "macos" | "wsl" | "linux" | "windows" | "other";

export type EnvironmentPattern = {
  devcontainer: boolean;
  tmux: boolean;
};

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

/** すでにあるスクリプトは、利用者の手直しを失わないよう書き換えない。 */
export async function writeLocalTmuxScript(opts: {
  packageRoot: string;
  repoRoot: string;
  dryRun?: boolean;
  /** Language of the screen text. */
  locale?: OutputLocale;
}): Promise<void> {
  await writeHostScript(LOCAL_TMUX_SCRIPT, { ...opts, keepExisting: true });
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

/** Dev Container では tmux がコンテナの中で動くため、ホストの tmux を求める `--tmux` は付けない。 */
function doctorFlags(pattern: EnvironmentPattern): string {
  if (pattern.devcontainer) return " --devcontainer";
  return pattern.tmux ? " --tmux" : "";
}

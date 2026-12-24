import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { gitEnvironment } from "./git-environment.js";
import { sharedTranslator } from "./messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "./output-locale.js";
import { environmentValue } from "./platform-spawn.js";
import { getOutputLocale, loadConfig } from "./specdojo-config.js";

/**
 * agent のコマンド（`command_template` など）は POSIX の shell の書き方を前提にする。Windows では
 * cmd.exe ではなく Git for Windows の `bash.exe` で動かし、引用符・コマンドの前の環境変数・
 * `"$(cat)"` を Linux・macOS と同じに扱う（PJR-GPHK）。`bash.exe` の探し方はこのファイルだけに置く。
 */

/** `bash.exe` を利用者が指定する環境変数。 */
export const GIT_BASH_ENV = "SPECDOJO_GIT_BASH";

const COMMAND_ENV = "SPECDOJO_AGENT_COMMAND";
// Node と MSYS では argv の引用符と `\` の読み方が違うため、コマンドは環境変数で渡し、argv は
// 決まった文だけにする。展開してから消すので、agent の環境には残らない。
const COMMAND_SCRIPT = `eval "unset ${COMMAND_ENV}; $${COMMAND_ENV}"`;

export type GitBashOptions = {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  exists?: (path: string) => boolean;
  /** `git --exec-path` の出力。git を起動できなければ undefined。 */
  gitExecPath?: () => string | undefined;
};

export type GitBashResolution = { path: string } | { path?: undefined; configured?: string };

function readGitExecPath(): string | undefined {
  const result = spawnSync("git", ["--exec-path"], {
    encoding: "utf8",
    env: { ...gitEnvironment(), GIT_EXEC_PATH: undefined },
    timeout: 15_000,
  });
  return result.error || result.status !== 0 ? undefined : result.stdout.trim();
}

/** WSL を起動する `bash.exe`（`System32`・Store の別名）かどうか。 */
function isWslBash(file: string): boolean {
  return /\\(?:system32|sysnative|syswow64|windowsapps)\\/i.test(path.win32.normalize(file));
}

/**
 * Git for Windows の `bash.exe` を、利用者の指定・`git` の場所・既定の導入先の順に探す。
 * 指定が使えないときは、ほかの候補へ黙って移らない。PATH の `bash` は WSL のことがあるため見ない。
 */
export function resolveGitBash(options: GitBashOptions = {}): GitBashResolution {
  const env = options.env ?? process.env;
  const exists = options.exists ?? existsSync;
  const usable = (file: string): boolean => !isWslBash(file) && exists(file);

  const configured = environmentValue(env, GIT_BASH_ENV)?.trim();
  if (configured) return usable(configured) ? { path: configured } : { configured };

  const roots: string[] = [];
  // 例: C:/Program Files/Git/mingw64/libexec/git-core。MSYS2 や Cygwin の git は `/usr/...` を返す。
  const execPath = (options.gitExecPath ?? readGitExecPath)();
  if (execPath && /^[a-z]:[\\/]/i.test(execPath)) {
    roots.push(path.win32.join(execPath, "..", "..", ".."));
  }
  for (const [name, directory] of [
    ["ProgramFiles", "Git"],
    ["ProgramW6432", "Git"],
    ["ProgramFiles(x86)", "Git"],
    ["LOCALAPPDATA", "Programs\\Git"],
  ] as const) {
    const base = environmentValue(env, name);
    if (base) roots.push(path.win32.join(base, directory));
  }
  // `usr\bin\bash.exe` は PATH を整えず、`cat` などが見つからないことがあるため候補にしない。
  const found = roots.map((root) => path.win32.join(root, "bin", "bash.exe")).find(usable);
  return found ? { path: found } : {};
}

/** `bash.exe` が見つからないときの案内。Windows 以外と、見つかったときは undefined。 */
export function gitBashProblem(
  options: GitBashOptions & { locale?: OutputLocale } = {},
): string | undefined {
  if ((options.platform ?? process.platform) !== "win32") return undefined;
  const resolution = resolveGitBash(options);
  return resolution.path === undefined ? missingMessage(resolution, options.locale) : undefined;
}

function missingMessage(
  resolution: { configured?: string },
  locale: OutputLocale = configuredLocale(),
): string {
  const t = sharedTranslator(locale);
  return resolution.configured
    ? t("gitBash.configuredMissing", { variable: GIT_BASH_ENV, path: resolution.configured })
    : t("gitBash.missing", { variable: GIT_BASH_ENV });
}

function configuredLocale(): OutputLocale {
  try {
    return getOutputLocale(loadConfig().config);
  } catch {
    return DEFAULT_OUTPUT_LOCALE;
  }
}

export type AgentCommandSpawn = {
  command: string;
  args: string[];
  shell: boolean;
  env: NodeJS.ProcessEnv;
};

/**
 * agent のコマンド文字列を spawn に渡す形にする。Linux・macOS は従来どおり `shell: true`、
 * Windows は `bash.exe -c` とする。`bash.exe` が無ければ、導入の案内を添えて止める。
 */
export function agentCommandSpawn(
  command: string,
  env: NodeJS.ProcessEnv = process.env,
  options: Omit<GitBashOptions, "env"> = {},
): AgentCommandSpawn {
  if ((options.platform ?? process.platform) !== "win32") {
    return { command, args: [], shell: true, env };
  }
  const bash = resolveGitBash({ ...options, env });
  if (bash.path === undefined) throw new Error(missingMessage(bash));
  return {
    command: bash.path,
    args: ["-c", COMMAND_SCRIPT],
    shell: false,
    env: {
      ...env,
      [COMMAND_ENV]: command,
      // Git Bash は Windows の実行ファイルへ渡す引数と環境変数のうち、`/` で始まる値や
      // `Edit(//c/...)` のような値をパスとして書き換える。変えずに渡させる。
      MSYS_NO_PATHCONV: "1",
      MSYS2_ARG_CONV_EXCL: "*",
      MSYS2_ENV_CONV_EXCL: "*",
    },
  };
}

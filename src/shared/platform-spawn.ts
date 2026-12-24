import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Windows で `.cmd` / `.bat` の shim（`npm.cmd`・`specdojo.cmd`・`markdownlint.cmd` など）を
 * `shell: false` で起動すると、Node 18.20.2・20.12.2 以降は `EINVAL` で失敗する
 * （CVE-2024-27980 の対策）。SpecDojo は shim の起動をすべてこの組み立てに通し、Windows では
 * `cmd.exe /d /s /c "<escape 済みのコマンド行>"` として起動する。POSIX では何も変えない。
 *
 * 引数の escape は cross-spawn と同じ規則に従う。cmd.exe の特殊文字を `^` で逃がし、shim が
 * 引数を `%*` でもう一度展開するため、shim では二重に逃がす。
 *
 * ComSpec / COMSPEC と PATH は CLI を起動した利用者の信頼済み実行環境として扱う
 * （PJR-FY4Q、CodeQL #11–#19）。shell の実行ファイル名は argv と分けて spawn に渡す。
 * この関数は環境を隔離する境界ではない。POSIX と通常の Windows 実行ファイルは argv のまま、
 * Windows shim だけが以下の escape を経て cmd.exe を使う。
 */
export type PlatformSpawn = {
  command: string;
  args: string[];
  /** cmd.exe へ組み立て済みのコマンド行を渡すため、Node による引数の再 quote を止める。 */
  windowsVerbatimArguments?: true;
};

export type PlatformSpawnOptions = {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
};

const CMD_META_CHARACTERS = /([()\][%!^"`<>&|;, *?])/g;
const SHIM_EXTENSIONS = new Set([".cmd", ".bat"]);
// 拡張子なしで渡される、npm の global install で shim になるコマンド。cmd.exe が PATHEXT で
// `.cmd` と `.exe` のどちらにも解決するため、実行ファイルとして入っていても動く。
const BARE_SHIM_COMMANDS = new Set([
  "npm",
  "npx",
  "pnpm",
  "yarn",
  "specdojo",
  "markdownlint",
  "claude",
  "codex",
  "opencode",
  "copilot",
  "devcontainer",
]);

function escapeCommand(command: string): string {
  return command.replace(CMD_META_CHARACTERS, "^$1");
}

function escapeArgument(argument: string): string {
  // MSVCRT の規則で `"` 直前の `\` を倍にし、`"` を `\"` にする。末尾の `\` も倍にする。
  let escaped = argument.replace(/(\\*)"/g, '$1$1\\"');
  escaped = escaped.replace(/(\\*)$/, "$1$1");
  escaped = `"${escaped}"`;
  // 1 回目は cmd.exe 自身、2 回目は shim の中の `%*` の展開に対して逃がす。
  return escaped.replace(CMD_META_CHARACTERS, "^$1").replace(CMD_META_CHARACTERS, "^$1");
}

/** Windows で cmd.exe を介す必要のある shim かどうか。`node.exe` など実行ファイルは対象外。 */
export function isWindowsShim(command: string): boolean {
  const extension = path.win32.extname(command).toLowerCase();
  if (SHIM_EXTENSIONS.has(extension)) return true;
  return extension === "" && BARE_SHIM_COMMANDS.has(path.win32.basename(command).toLowerCase());
}

/**
 * 環境変数の値。Windows の名前は大文字と小文字を区別しないが、`process.env` の写しでは
 * `PATH` で `Path` を引けないため、区別せずに探す。
 */
export function environmentValue(env: NodeJS.ProcessEnv, name: string): string | undefined {
  if (env[name] !== undefined) return env[name];
  const key = Object.keys(env).find((entry) => entry.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : env[key];
}

/**
 * Windows で、拡張子のないコマンド名を PATH の `.exe` か `.cmd` の実体へ解決する。`platformSpawn` の
 * 二重の escape は shim にしか合わないため、`claude.exe` のような実行ファイルは shim と分けて
 * 直接起動させる。見つからない名前と POSIX では、そのまま返す。
 */
export function resolveWindowsCommand(
  command: string,
  options: PlatformSpawnOptions & { exists?: (path: string) => boolean } = {},
): string {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32" || /[\\/]/.test(command) || path.win32.extname(command)) return command;
  const exists = options.exists ?? existsSync;
  const searchPath = environmentValue(options.env ?? process.env, "PATH") ?? "";
  for (const entry of searchPath.split(";")) {
    const directory = entry.trim().replace(/^"(.*)"$/, "$1");
    if (!directory) continue;
    for (const extension of [".exe", ".cmd", ".bat"]) {
      const candidate = path.win32.join(directory, `${command}${extension}`);
      if (exists(candidate)) return candidate;
    }
  }
  return command;
}

/** npm の実行ファイル名。Windows では shim の `npm.cmd` を返す。 */
export function npmExecutable(platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? "npm.cmd" : "npm";
}

/** `node_modules/.bin` の shim 名。Windows では `<name>.cmd` を返す。 */
export function binShimName(name: string, platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? `${name}.cmd` : name;
}

/**
 * `node` に渡す tsx の入口。POSIX の `node_modules/.bin/tsx` は `dist/cli.mjs` への symlink だが、
 * Windows の `.bin/tsx` は sh のスクリプトで `node` では読めないため、パッケージの実体を指す。
 */
export function tsxCliPath(root: string, platform: NodeJS.Platform = process.platform): string {
  return platform === "win32"
    ? path.join(root, "node_modules", "tsx", "dist", "cli.mjs")
    : path.join(root, "node_modules", ".bin", "tsx");
}

/**
 * ディレクトリへの link の種類。Windows の symlink は管理者権限か開発者モードが要るため、
 * 権限の要らない junction を使う。
 */
export function directoryLinkType(
  platform: NodeJS.Platform = process.platform,
): "dir" | "junction" {
  return platform === "win32" ? "junction" : "dir";
}

/** spawn の options へ足す項目。Windows の shim のときだけ `windowsVerbatimArguments` を持つ。 */
export function platformSpawnOptions(invocation: PlatformSpawn): {
  windowsVerbatimArguments?: true;
} {
  return invocation.windowsVerbatimArguments ? { windowsVerbatimArguments: true } : {};
}

/**
 * job の段の command を、その platform の shell で動かす形に組み立てる。Windows では
 * `cmd.exe /d /s /c "<command>"` とし、Node が `"` を `\"` に書き換えないよう verbatim で渡す
 * （`/s` が外側の引用符だけを外す）。POSIX では `/bin/sh -eu -c <command>` とする。
 */
export function shellCommandSpawn(
  command: string,
  options: PlatformSpawnOptions = {},
): PlatformSpawn {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32") return { command: "/bin/sh", args: ["-eu", "-c", command] };
  const env = options.env ?? process.env;
  return {
    command: env.ComSpec || env.COMSPEC || "cmd.exe",
    args: ["/d", "/s", "/c", `"${command}"`],
    windowsVerbatimArguments: true,
  };
}

/** `platformSpawn` の結果と、spawn の options へそのまま広げる項目の組。 */
export function spawnInvocation(
  command: string,
  args: readonly string[],
): PlatformSpawn & { options: { windowsVerbatimArguments?: true } } {
  const invocation = platformSpawn(command, args);
  return { ...invocation, options: platformSpawnOptions(invocation) };
}

/** shim を含むコマンドを、その platform で `shell: false` のまま起動できる形に組み立てる。 */
export function platformSpawn(
  command: string,
  args: readonly string[],
  options: PlatformSpawnOptions = {},
): PlatformSpawn {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32" || !isWindowsShim(command)) return { command, args: [...args] };
  // cmd.exe のコマンド行は改行で終わるため、改行を含む引数は shim へ渡せない。黙って切らずに止める。
  const multiline = args.find((argument) => /[\r\n]/.test(argument));
  if (multiline !== undefined) {
    throw new Error(
      `Cannot pass an argument with a line break to ${command} through cmd.exe on Windows: ` +
        `${JSON.stringify(multiline.slice(0, 80))}. Pass the text through a file instead.`,
    );
  }
  const env = options.env ?? process.env;
  const shell = env.ComSpec || env.COMSPEC || "cmd.exe";
  const line = [escapeCommand(command), ...args.map(escapeArgument)].join(" ");
  return {
    command: shell,
    args: ["/d", "/s", "/c", `"${line}"`],
    windowsVerbatimArguments: true,
  };
}

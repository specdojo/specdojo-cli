// Windows の npm・npx・pnpm・yarn（`.cmd` の shim）を、引数を変えずに起動する形へ組み立てる。
// `shell: true` では cmd.exe が `specdojo@^0.19.0` の `^` を消す。escape は本体の
// `src/shared/platform-spawn.ts` と同じ規則にする（この package は本体に依存しないため写しを持つ）。

import { existsSync } from "node:fs";
import path from "node:path";

const PACKAGE_MANAGERS = new Set(["npm", "npx", "pnpm", "yarn"]);
const CMD_META_CHARACTERS = /([()\][%!^"`<>&|;, *?])/g;

/** @param {NodeJS.ProcessEnv} env @param {string} name */
function environmentValue(env, name) {
  const key = Object.keys(env).find((entry) => entry.toLowerCase() === name);
  return key === undefined ? undefined : env[key];
}

/**
 * PATH にある実体。pnpm には単体の `pnpm.exe` があり、shim 用の二重の escape が合わないため見分ける。
 * @param {string} command
 * @param {NodeJS.ProcessEnv} env
 * @param {(path: string) => boolean} exists
 */
function resolveCommand(command, env, exists) {
  for (const entry of (environmentValue(env, "path") ?? "").split(";")) {
    const directory = entry.trim().replace(/^"(.*)"$/, "$1");
    if (!directory) continue;
    for (const extension of [".exe", ".cmd"]) {
      const candidate = path.win32.join(directory, `${command}${extension}`);
      if (exists(candidate)) return candidate;
    }
  }
  return `${command}.cmd`;
}

/** @param {string} argument */
function escapeArgument(argument) {
  const quoted = `"${argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, "$1$1")}"`;
  // 1 回目は cmd.exe 自身、2 回目は shim の中の `%*` の展開に対して逃がす。
  return quoted.replace(CMD_META_CHARACTERS, "^$1").replace(CMD_META_CHARACTERS, "^$1");
}

/**
 * @param {string} command
 * @param {readonly string[]} args
 * @param {{ platform?: NodeJS.Platform; env?: NodeJS.ProcessEnv; exists?: (path: string) => boolean }} [options]
 * @returns {import("./platform-spawn.d.ts").PlatformSpawn}
 */
export function platformSpawn(command, args, options = {}) {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32" || !PACKAGE_MANAGERS.has(command)) {
    return { command, args: [...args], options: {} };
  }
  const env = options.env ?? process.env;
  const resolved = resolveCommand(command, env, options.exists ?? existsSync);
  if (resolved.endsWith(".exe")) return { command: resolved, args: [...args], options: {} };
  const multiline = args.find((argument) => /[\r\n]/.test(argument));
  if (multiline !== undefined) {
    throw new Error(`Cannot pass an argument with a line break to ${command} on Windows`);
  }
  const line = [resolved.replace(CMD_META_CHARACTERS, "^$1"), ...args.map(escapeArgument)];
  return {
    command: environmentValue(env, "comspec") || "cmd.exe",
    args: ["/d", "/s", "/c", `"${line.join(" ")}"`],
    options: { windowsVerbatimArguments: true },
  };
}

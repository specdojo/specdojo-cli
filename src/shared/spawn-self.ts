import { existsSync } from "node:fs";
import { specdojoRootDir } from "./specdojo-config.js";
import { tsxCliPath } from "./platform-spawn.js";

/**
 * Returns [executablePath, fullArgs] to re-invoke the current entry script
 * with the given sub-command args.
 *
 * When the entry script is a .ts file (running via tsx), finds the local tsx
 * binary so that child processes can also handle TypeScript imports.
 * Falls back to node when the script is already compiled .js.
 * The `npx` fallback is a shim on Windows; spawn the result through `spawnInvocation`.
 */
export function selfRunArgs(subArgs: string[]): [string, string[]] {
  const script = process.argv[1];
  if (!script.endsWith(".ts")) {
    return [process.execPath, [script, ...subArgs]];
  }
  const localTsx = tsxCliPath(specdojoRootDir());
  if (existsSync(localTsx)) {
    return [process.execPath, [localTsx, script, ...subArgs]];
  }
  // npx tsx as last resort (slower first-run)
  return ["npx", ["tsx", script, ...subArgs]];
}

/** Quote one word for the shell that runs job and routine steps (cmd.exe on Windows). */
export function quoteShellWord(
  value: string,
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform === "win32") return `"${value.replaceAll('"', '""')}"`;
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/** Shell command prefix that re-invokes the exact CLI entry used by this process. */
export function selfRunCommand(platform: NodeJS.Platform = process.platform): string {
  const [executable, args] = selfRunArgs([]);
  return [executable, ...args].map((value) => quoteShellWord(value, platform)).join(" ");
}

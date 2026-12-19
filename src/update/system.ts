import { spawn } from "node:child_process";
import { platformSpawn, platformSpawnOptions } from "../shared/platform-spawn.js";

export function runCommand(
  command: { command: string; args: readonly string[] },
  cwd: string,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const invocation = platformSpawn(command.command, command.args);
    const child = spawn(invocation.command, invocation.args, {
      cwd,
      stdio: "inherit",
      ...platformSpawnOptions(invocation),
    });
    child.on("error", (error) => {
      reject(new Error(`Cannot start ${command.command}: ${error.message}`, { cause: error }));
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

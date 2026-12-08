import { resolve } from "node:path";
import type { AgentProvider } from "../shared/specdojo-config.js";
import {
  OPENCODE_CONFIG_CONTENT_ENV,
  opencodeAgentNameFromCommand,
  opencodeExtraRootConfig,
  splitLeadingOpencodeConfig,
} from "./opencode-permissions.js";
import { claudeRulePath } from "./task-repos.js";

/**
 * Read-only extra roots for an agent launched from a resolved shell command (PJR-3VG0). A grader
 * reads documents of declared repositories outside its working directory but writes only the
 * grade result in it, so every provider gets the directories without write access.
 */

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/**
 * Launch arguments that let the agent read `dirs` while denying edits there. Returns [] for
 * providers that already read outside the workspace (codex workspace-write) or whose only flag
 * would grant writes (antigravity), and for providers without a launch flag.
 */
export function agentReadOnlyRootArguments(
  provider: AgentProvider | undefined,
  dirs: readonly string[],
): string[] {
  const roots = [...new Set(dirs.map((dir) => resolve(dir)))];
  if (roots.length === 0) return [];
  switch (provider) {
    case "claude":
      return [
        "--add-dir",
        ...roots,
        "--disallowedTools",
        ...roots.map(
          (root) =>
            `Edit(/${claudeRulePath(root)
              .replaceAll("\\", "/")
              .replace(/[?*[\]]/g, "\\$&")}/**)`,
        ),
      ];
    case "copilot":
      return roots.flatMap((root) => {
        const pattern = root.replaceAll("\\", "/").replace(/[?*[\]]/g, (char) => `[${char}]`);
        return ["--add-dir", root, "--deny-tool", `write(${pattern}/**)`];
      });
    default:
      return [];
  }
}

/**
 * Give the agent read-only access to `dirs` in a resolved shell command (unchanged when there are
 * none). OpenCode gets an `OPENCODE_CONFIG_CONTENT` assignment that allows the directories as
 * external directories and denies edits there; other providers get launch arguments appended.
 */
export function withAgentReadOnlyRoots(
  command: string,
  provider: AgentProvider | undefined,
  dirs: readonly string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  if (dirs.length === 0) return command;
  if (provider === "opencode") {
    const agentName = opencodeAgentNameFromCommand(command);
    if (!agentName) {
      throw new Error(
        `OpenCode command needs --agent <name> to scope the read-only directories: ${command}`,
      );
    }
    const split = splitLeadingOpencodeConfig(command);
    const config = opencodeExtraRootConfig(
      split.config ?? (options.env ?? process.env)[OPENCODE_CONFIG_CONTENT_ENV],
      agentName,
      [],
      options.cwd ?? process.cwd(),
      "read",
      dirs.map((dir) => resolve(dir)),
    );
    return `${OPENCODE_CONFIG_CONTENT_ENV}=${shellQuote(config)} ${split.command}`;
  }
  const args = agentReadOnlyRootArguments(provider, dirs);
  if (args.length === 0) return command;
  return `${command} ${args.map(shellQuote).join(" ")}`;
}

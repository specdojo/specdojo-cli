import { spawn, type SpawnOptions } from "node:child_process";
import { readFileSync } from "node:fs";
import { constants as osConstants } from "node:os";
import { resolve } from "node:path";
import { resolveReferences, validateReferences } from "../shared/reference-directories.js";
import {
  agentExtraRootArguments,
  claudeRulePath,
  resolveProductRepos,
} from "../exec/task-repos.js";
import {
  OPENCODE_CONFIG_CONTENT_ENV,
  opencodeAgentNameFromArguments,
  opencodeExtraRootConfig,
} from "../exec/opencode-permissions.js";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  platformSpawn,
  platformSpawnOptions,
  resolveWindowsCommand,
} from "../shared/platform-spawn.js";
import {
  getOutputLocale,
  loadConfig,
  resolveExternalProjects,
  specdojoRootDir,
  type AgentProvider,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { antigravitySessionArguments } from "../exec/antigravity-session.js";

export type OrchestratorProvider = Exclude<AgentProvider, "custom">;

const ORCHESTRATOR_EXECUTABLES: Readonly<Record<OrchestratorProvider, string>> = {
  claude: "claude",
  codex: "codex",
  antigravity: "agy",
  copilot: "copilot",
  opencode: "opencode",
};

const ORCHESTRATOR_CONFIG_ROOT_ENV = "SPECDOJO_ORCHESTRATOR_CONFIG_ROOT";

export interface OrchestratorLaunch {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
}

interface OrchestratorSignalProcess {
  on(signal: NodeJS.Signals, listener: () => void): unknown;
  off(signal: NodeJS.Signals, listener: () => void): unknown;
}

/**
 * 対象の project。対話の `init` の直後のように `projects` が空で、指定も無ければ undefined を返す。
 * 最初の project はオーケストレーターとの会話で作るため、呼び出し側は project なしで起動する。
 */
export function resolveOrchestratorProjectId(
  config: SpecDojoConfig,
  projectOption: string | undefined,
  env: NodeJS.ProcessEnv,
): string | undefined {
  const projectId =
    projectOption?.trim() ||
    env.SPECDOJO_PROJECT?.trim() ||
    config.current_project?.trim() ||
    Object.keys(config.projects)[0];
  if (!projectId) return undefined;
  if (!config.projects[projectId]) {
    throw new Error(`Unknown project: ${projectId}`);
  }
  return projectId;
}

function opencodeAgentName(args: readonly string[]): string {
  const selected = opencodeAgentNameFromArguments(args);
  if (!selected) {
    throw new Error(
      "OpenCode orchestrator launch requires --agent <name> so repository permissions can be scoped to that agent.",
    );
  }
  return selected;
}

export function buildOrchestratorLaunch(options: {
  provider: OrchestratorProvider;
  providerArgs: readonly string[];
  repoRoots: readonly string[];
  referenceRoots?: readonly string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
}): OrchestratorLaunch {
  const env = { ...(options.env ?? process.env) };
  const args =
    options.provider === "antigravity"
      ? antigravitySessionArguments({
          role: "orchestrator",
          cwd: options.cwd,
          repoRoots: options.repoRoots,
          referenceRoots: options.referenceRoots,
          providerArgs: options.providerArgs,
        })
      : [...options.providerArgs];
  const references = [...new Set(options.referenceRoots ?? [])];
  if (options.provider === "opencode" && (options.repoRoots.length > 0 || references.length > 0)) {
    env[OPENCODE_CONFIG_CONTENT_ENV] = opencodeExtraRootConfig(
      env[OPENCODE_CONFIG_CONTENT_ENV],
      opencodeAgentName(args),
      options.repoRoots,
      options.cwd,
      "write",
      references,
    );
  } else if (options.provider !== "antigravity") {
    args.push(...agentExtraRootArguments(options.provider, options.repoRoots));
    if (references.length > 0) {
      switch (options.provider) {
        case "claude":
          // Normalize every backslash before glob escaping; none remain to cancel an escape (#20).
          args.push(
            "--add-dir",
            ...references,
            "--disallowedTools",
            ...references.map(
              (root) =>
                `Edit(/${claudeRulePath(root)
                  .replaceAll("\\", "/")
                  .replace(/[?*[\]]/g, "\\$&")}/**)`,
            ),
          );
          break;
        case "copilot":
          for (const root of references) {
            const pattern = root.replaceAll("\\", "/").replace(/[?*[\]]/g, (char) => `[${char}]`);
            args.push("--add-dir", root, "--deny-tool", `write(${pattern}/**)`);
          }
          break;
        case "codex":
          // workspace-write already permits reads outside the workspace. --add-dir would
          // grant writes, so references must never be passed to that option.
          args.push(
            "--sandbox",
            "workspace-write",
            "-c",
            "sandbox_workspace_write.writable_roots=[]",
            "-c",
            "sandbox_workspace_write.exclude_slash_tmp=true",
            "-c",
            "sandbox_workspace_write.exclude_tmpdir_env_var=true",
          );
          break;
      }
    }
  }
  return {
    command: ORCHESTRATOR_EXECUTABLES[options.provider],
    args,
    cwd: options.cwd,
    env,
  };
}

/**
 * `--prompt-file` の本文を、最初の指示として provider に渡す引数。Windows では、`codex.cmd` のような
 * shim が改行を含む引数を受け取れず、コマンド行の長さにも上限があるため、本文の代わりに
 * 「このファイルを読む」という 1 行を渡す。
 */
export function orchestratorPromptArguments(options: {
  provider: OrchestratorProvider;
  promptFile: string;
  cwd: string;
  locale?: OutputLocale;
  platform?: NodeJS.Platform;
}): string[] {
  const { provider, promptFile } = options;
  const t = sharedTranslator(options.locale);
  if (provider !== "codex" && provider !== "antigravity") {
    throw new Error(t("orchestrator.promptFileUnsupported", { provider }));
  }
  const path = resolve(options.cwd, promptFile);
  let prompt: string;
  try {
    prompt = readFileSync(path, "utf8").replace(/\n+$/, "");
  } catch (error) {
    throw new Error(t("orchestrator.promptFileMissing", { path }), { cause: error });
  }
  if ((options.platform ?? process.platform) === "win32") {
    prompt = t("orchestrator.promptFileInstruction", { path: path.replaceAll("\\", "/") });
  }
  return provider === "antigravity" ? ["-i", prompt] : [prompt];
}

export function resolveOrchestratorLaunch(options: {
  provider: OrchestratorProvider;
  providerArgs: readonly string[];
  project?: string;
  promptFile?: string;
  env?: NodeJS.ProcessEnv;
}): OrchestratorLaunch {
  const env = options.env ?? process.env;
  const rootDir = specdojoRootDir();
  const configuredRoot = env[ORCHESTRATOR_CONFIG_ROOT_ENV]?.trim();
  const configRootDir = configuredRoot ? resolve(rootDir, configuredRoot) : rootDir;
  const { config, configPath } = loadConfig(configRootDir);
  if (!config) throw new Error(`No config found: ${configPath}`);
  if (configRootDir !== rootDir) {
    const errors = validateReferences(configRootDir, config, [rootDir]);
    if (errors.length > 0)
      throw new Error(`Invalid references (${configPath}):\n${errors.join("\n")}`);
  }
  const projectId = resolveOrchestratorProjectId(config, options.project, env);
  const repos = projectId ? resolveProductRepos(configRootDir, config.projects[projectId]) : [];
  const externalProjects = resolveExternalProjects(configRootDir, config);
  const repoRoots = [
    ...new Set([
      ...repos.map((repo) => repo.repoRoot),
      ...externalProjects.map((project) => project.repoRoot),
    ]),
  ];
  // 本文を先に置き、利用者が足した可変長の引数（codex の `--image` など）に取り込まれないようにする。
  const promptArgs = options.promptFile
    ? orchestratorPromptArguments({
        provider: options.provider,
        promptFile: options.promptFile,
        cwd: process.cwd(),
        locale: getOutputLocale(config),
      })
    : [];
  const launch = buildOrchestratorLaunch({
    provider: options.provider,
    providerArgs: [...promptArgs, ...options.providerArgs],
    repoRoots,
    referenceRoots: resolveReferences(configRootDir, config).map((entry) => entry.root),
    cwd: rootDir,
    env,
  });
  delete launch.env[ORCHESTRATOR_CONFIG_ROOT_ENV];
  return launch;
}

export function parseOrchestratorProvider(value: string): OrchestratorProvider {
  if (Object.hasOwn(ORCHESTRATOR_EXECUTABLES, value)) {
    return value as OrchestratorProvider;
  }
  throw new Error(
    `Unknown orchestrator provider: ${value}. Available: ${Object.keys(ORCHESTRATOR_EXECUTABLES).join(", ")}`,
  );
}

export async function runOrchestratorLaunch(
  launch: OrchestratorLaunch,
  spawnProcess: typeof spawn = spawn,
  signalProcess: OrchestratorSignalProcess = process,
  target: { platform?: NodeJS.Platform; exists?: (path: string) => boolean } = {},
): Promise<number> {
  return await new Promise<number>((resolveExit, reject) => {
    const lookup = { ...target, env: launch.env };
    const invocation = platformSpawn(
      resolveWindowsCommand(launch.command, lookup),
      launch.args,
      lookup,
    );
    const spawnOptions: SpawnOptions = {
      cwd: launch.cwd,
      env: launch.env,
      stdio: "inherit",
      ...platformSpawnOptions(invocation),
    };
    const child = spawnProcess(invocation.command, invocation.args, spawnOptions);
    const signalHandlers: Array<[NodeJS.Signals, () => void]> = [];
    let settled = false;

    const addSignalHandler = (signal: NodeJS.Signals, handler: () => void): void => {
      signalHandlers.push([signal, handler]);
      signalProcess.on(signal, handler);
    };
    const cleanupSignalHandlers = (): void => {
      for (const [signal, handler] of signalHandlers) {
        signalProcess.off(signal, handler);
      }
    };
    const settle = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      cleanupSignalHandlers();
      callback();
    };

    addSignalHandler("SIGINT", () => undefined);
    addSignalHandler("SIGQUIT", () => undefined);
    for (const signal of ["SIGTERM", "SIGHUP"] as const) {
      addSignalHandler(signal, () => {
        child.kill(signal);
      });
    }

    child.once("error", (error) => {
      settle(() => reject(error));
    });
    child.once("exit", (code, signal) => {
      settle(() => {
        resolveExit(code ?? (signal ? 128 + osConstants.signals[signal] : 0));
      });
    });
  });
}

/** `specdojo orchestrator launch` の本体。provider を解決して起動し、終了コードを引き継ぐ。 */
export async function runOrchestratorLaunchCommand(
  providerArgs: string[],
  opts: { provider: string; project?: string; promptFile?: string },
): Promise<void> {
  try {
    const launch = resolveOrchestratorLaunch({
      provider: parseOrchestratorProvider(opts.provider),
      providerArgs,
      project: opts.project,
      promptFile: opts.promptFile,
    });
    const exitCode = await runOrchestratorLaunch(launch);
    if (exitCode !== 0) process.exitCode = exitCode;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

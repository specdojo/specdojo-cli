import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { constants as osConstants } from "node:os";
import { join, resolve } from "node:path";
import { localProjectIds } from "../shared/local-projects.js";
import { registerLifecyclePoolPath } from "../register/lifecycle-lock.js";
import {
  CrossProcessMutex,
  GIT_LOCK_TOKENS_ENV,
  isLiveLock,
  livePoolHolders,
} from "../shared/cross-process-lock.js";
import {
  AGENT_ROLE_ENV,
  AGENT_ROLE_GUIDANCE,
  isAgentRoleEnvironment,
} from "../shared/agent-role.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { restoreIndexAfterPathspecCommit } from "../shared/git.js";
import {
  getProjectExecutionPath,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { isInAgentWorkTree, resolveAgentReadLocation } from "./agent-read-scope.js";

const READ_COMMANDS = new Set([
  "status",
  "log",
  "diff",
  "show",
  "grep",
  "ls-files",
  "ls-tree",
  "rev-parse",
  "rev-list",
  "describe",
  "shortlog",
  "name-rev",
  "merge-base",
  "cat-file",
  "version",
  "help",
]);
// Keep this explicit: unknown commands can expand aliases (including !shell aliases)
// or launch git-* executables. Do not resolve them by executing Git first.
const SUPPORTED_COMMANDS = new Set([
  ...READ_COMMANDS,
  "add",
  "am",
  "annotate",
  "apply",
  "blame",
  "branch",
  "bundle",
  "check-attr",
  "check-ignore",
  "check-mailmap",
  "check-ref-format",
  "checkout",
  "cherry",
  "cherry-pick",
  "clean",
  "clone",
  "commit",
  "config",
  "count-objects",
  "diff-files",
  "diff-index",
  "diff-tree",
  "fetch",
  "for-each-ref",
  "fsck",
  "gc",
  "init",
  "ls-remote",
  "merge",
  "mv",
  "notes",
  "pull",
  "range-diff",
  "rebase",
  "reflog",
  "remote",
  "repack",
  "replace",
  "reset",
  "restore",
  "revert",
  "rm",
  "show-branch",
  "show-ref",
  "sparse-checkout",
  "stash",
  "switch",
  "tag",
  "update-index",
  "update-ref",
  "var",
  "verify-commit",
  "verify-pack",
  "verify-tag",
  "worktree",
]);
const REMOTE_WRITE_COMMANDS = new Set(["push", "send-pack", "http-push", "receive-pack"]);
const PUSH_GUIDANCE =
  "Push must be performed by a human or through specdojo guarded-push (PJR-D4RJ).";
const VALUE_OPTIONS = ["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"];
const FLAG_OPTIONS = new Set([
  "--bare",
  "--no-pager",
  "--paginate",
  "-p",
  "-P",
  "--no-replace-objects",
  "--literal-pathspecs",
  "--glob-pathspecs",
  "--noglob-pathspecs",
  "--icase-pathspecs",
  "--no-optional-locks",
  "--no-lazy-fetch",
  "--no-advice",
]);

// agent の環境で通す読み取りのコマンド。`branch`・`tag`・`remote`・`config`・`stash`・`worktree`・
// `reflog` は同じ名前で書き込みもできるため入れない（一覧に無いものは拒む）。
const AGENT_READ_COMMANDS = new Set([
  ...READ_COMMANDS,
  "blame",
  "annotate",
  "check-attr",
  "check-ignore",
  "cherry",
  "count-objects",
  "diff-files",
  "diff-index",
  "diff-tree",
  "for-each-ref",
  "range-diff",
  "show-branch",
  "show-ref",
]);
// 別の設定や Git ディレクトリを指す指定。`-C` だけは、登録したリポジトリの作業ツリーに限って通す。
const AGENT_REFUSED_GLOBALS = [...VALUE_OPTIONS.filter((option) => option !== "-C"), "--bare"];

// ファイルへの出力（`--output`）と pager の起動（`--open-files-in-pager`）。Git は長いオプションの
// 省略形も受け付ける。`--output-indicator-new` などの別のオプションは含めない。
const OUTPUT_OPTION = /^--(?:ou(?:t(?:p(?:ut?)?)?)?(?:=|$)|op)/u;
// `git grep` の `-O[<pager>]`。`-nO` や `-5O` のように、値を取らない短いオプションの後ろにもつなげられる。
// 値を取るオプション（`-e` など）の後ろの `O` は値の一部なので含めない。
const GREP_PAGER_OPTION = /^-[^-efmABC]*O/u;

// オプションの値に取ったファイルを読む指定と、リポジトリに無いファイルを読む指定。作業ツリーの中から
// 外を指すシンボリックリンクも読めるため、値の指す場所によらず拒む。
type FileOptions = {
  /** 長いオプションと、拒む最も短い省略形。`--exclude` や `--ignore-rev` などの別のオプションは含めない。 */
  long?: readonly (readonly [option: string, shortest: string])[];
  /** 短いオプション。つなげた形も含める。値を取るオプションの後ろの文字は値の一部なので含めない。 */
  short?: readonly RegExp[];
};
const ORDER_FILE_OPTION = /^-[^-SGIL]*O/u;
const NO_INDEX_OPTION = ["--no-index", "--no-ind"] as const;
const LOG_FILE_OPTIONS: FileOptions = { short: [ORDER_FILE_OPTION] };
const DIFF_FILE_OPTIONS: FileOptions = { long: [NO_INDEX_OPTION], short: [ORDER_FILE_OPTION] };
const BLAME_FILE_OPTIONS: FileOptions = {
  long: [
    ["--contents", "--con"],
    ["--ignore-revs-file", "--ignore-revs"],
  ],
  short: [/^-[^-L]*S/u, ORDER_FILE_OPTION],
};
const AGENT_FILE_OPTIONS = new Map<string, FileOptions>([
  ["log", LOG_FILE_OPTIONS],
  ["show", LOG_FILE_OPTIONS],
  ["shortlog", LOG_FILE_OPTIONS],
  ["rev-list", LOG_FILE_OPTIONS],
  ["range-diff", LOG_FILE_OPTIONS],
  ["diff", DIFF_FILE_OPTIONS],
  ["diff-files", DIFF_FILE_OPTIONS],
  ["diff-index", DIFF_FILE_OPTIONS],
  ["diff-tree", DIFF_FILE_OPTIONS],
  ["blame", BLAME_FILE_OPTIONS],
  ["annotate", BLAME_FILE_OPTIONS],
  ["grep", { long: [["--file", "--fi"], NO_INDEX_OPTION], short: [/^-[^-efmABC]*f/u] }],
  [
    "ls-files",
    {
      long: [
        ["--exclude-from", "--exclude-"],
        ["--exclude-per-directory", "--exclude-"],
      ],
      short: [/^-[^-x]*X/u],
    },
  ],
  ["rev-parse", { long: [["--resolve-git-dir", "--resolve-git-dir"]] }],
]);

function readsNamedFile(command: string, arg: string): boolean {
  const { long = [], short = [] } = AGENT_FILE_OPTIONS.get(command) ?? {};
  const name = arg.split("=", 1)[0];
  return (
    long.some(([option, shortest]) => name.startsWith(shortest) && option.startsWith(name)) ||
    short.some((pattern) => pattern.test(arg))
  );
}

function refused(what: string): string {
  return (
    `specdojo git refuses ${what} during executor/reporter execution (${AGENT_ROLE_ENV} is set): ` +
    "an agent may only read the repository it works in or, with one -C <path>, any work tree of " +
    `the project repository and of the repositories declared in its repos. ${AGENT_ROLE_GUIDANCE}`
  );
}

/** `-C <path>` の path。`-C<path>` と続けた形は Git が受け付けないため含めない。 */
function gitLocations(globals: readonly string[]): string[] {
  return globals.filter((_, index) => globals[index - 1] === "-C");
}

/**
 * executor・reporter の環境で `specdojo git` を拒む理由。通すときは undefined。
 * 読み取りのコマンドだけを通し、書き込みと、別の設定の指定と、作業ツリーの外のファイルを読める指定を
 * 拒む（PJR-0ETK・PJR-VMSF）。`-C` の先を読めるかどうかは `resolveAgentReadLocation`（PJR-B2PE）、
 * `diff` のパスは `agentDiffPathRefusal` が、続けて決める。
 */
export function agentGitRefusal(args: readonly string[]): string | undefined {
  const { globals } = inspectGitArguments(args);
  const global = globals.find((arg) =>
    AGENT_REFUSED_GLOBALS.some((option) =>
      option.startsWith("--")
        ? arg === option || arg.startsWith(`${option}=`)
        : arg.startsWith(option),
    ),
  );
  if (global) return refused(`the global option ${global}`);
  const attached = globals.find((arg, index) => /^-C./u.test(arg) && globals[index - 1] !== "-C");
  if (attached) return refused(`${attached} (write it as -C <path>)`);
  const locations = gitLocations(globals);
  if (locations.length > 1) return refused("more than one -C");
  const command = args[globals.length];
  const rest = args.slice(globals.length + 1);
  // `--version` / `--help` は Git のコマンドを起動しない。
  const isFlag = command === undefined || command.startsWith("-");
  if (isFlag || command === "help") {
    // `/` を含む名前は、man がファイルのパスとして開く。
    const page = rest.find((arg) => /[\\/]/u.test(arg));
    if (page) return refused(`${command} ${page}, which can read a file outside the work tree`);
  }
  if (isFlag) return undefined;
  if (!AGENT_READ_COMMANDS.has(command)) {
    return refused(`${command}, which is not a read-only command`);
  }
  // 読み取りのコマンドでも、ファイルへの出力と、pager として任意のコマンドを起動する指定は拒む。
  // `--` の後ろも調べる。`-S --` や `-e --` では `--` がオプションの値になり、`blame -- <file> <rev>`
  // では Git が後ろの引数を `--` の前へ移すため、`--` の位置からは後ろが効かないと言い切れない。
  const hint =
    "(even after --; write a path that starts with - as ./<path>, and a grep pattern with [-])";
  const writing = rest.find(
    (arg) => OUTPUT_OPTION.test(arg) || (command === "grep" && GREP_PAGER_OPTION.test(arg)),
  );
  if (writing) return refused(`${command} ${writing} ${hint}`);
  const reading = rest.find((arg) => readsNamedFile(command, arg));
  return reading
    ? refused(`${command} ${reading}, which can read a file outside the work tree ${hint}`)
    : undefined;
}

/**
 * agent の `diff` が作業ツリーの外のファイルを読む理由。通すときは undefined。`git diff <path> <path>` は、
 * 最後の 2 つの引数のどちらかが外を指すと、`--no-index` が無くても 2 つのファイルをそのまま比べる。
 * `cwd` は Git を起動する場所。
 */
export function agentDiffPathRefusal(args: readonly string[], cwd: string): string | undefined {
  const { globals } = inspectGitArguments(args);
  if (args[globals.length] !== "diff") return undefined;
  const outside = args
    .slice(globals.length + 1)
    .slice(-2)
    .find((arg) => !arg.startsWith("-") && !isInAgentWorkTree(arg, cwd));
  return outside === undefined
    ? undefined
    : refused(`diff ${outside}, which is outside the work tree it runs in`);
}

export function inspectGitArguments(args: readonly string[]): {
  globals: string[];
  needsLock: boolean;
} {
  const globals: string[] = [];
  let customConfig = false;
  let index = 0;
  while (index < args.length && args[index].startsWith("-")) {
    const arg = args[index++];
    if (arg === "--version" || arg === "--help" || arg === "-h") {
      return { globals, needsLock: false };
    }
    const valueOption = VALUE_OPTIONS.find(
      (option) =>
        arg === option ||
        (option.startsWith("--") ? arg.startsWith(`${option}=`) : arg.startsWith(option)),
    );
    if (valueOption) {
      globals.push(arg);
      if (arg === valueOption) {
        if (index === args.length) throw new Error(`Missing value for git ${arg}`);
        globals.push(args[index++]);
      }
      if (valueOption === "-c" || valueOption === "--config-env") customConfig = true;
    } else if (FLAG_OPTIONS.has(arg)) {
      globals.push(arg);
    } else {
      throw new Error(`Unsupported git global option: ${arg}`);
    }
  }
  const command = args[index];
  if (REMOTE_WRITE_COMMANDS.has(command)) {
    throw new Error(`specdojo git refuses remote-writing command: ${command}. ${PUSH_GUIDANCE}`);
  }
  if (!SUPPORTED_COMMANDS.has(command)) {
    throw new Error(
      `Unsupported git command: ${command ?? "(missing)"}. Aliases and external commands are not allowed. ${PUSH_GUIDANCE}`,
    );
  }
  // Output-writing variants and custom configuration join the same queue as writes.
  const writesOutput = args
    .slice(index + 1)
    .some((arg) => arg === "--output" || arg.startsWith("--output="));
  return { globals, needsLock: customConfig || !READ_COMMANDS.has(command) || writesOutput };
}

// `commit ... -- <pathspec>` の pathspec を返す。`--` の無い commit や commit 以外は空を返す。
// pathspec 付きの commit は一時 index で行われ、hook が整形した内容が本来の index に残るため、
// 呼び出し側が commit の後に index を戻す対象にする（PJR-Y3XS）。
export function commitPathspecs(args: readonly string[]): string[] {
  const { globals } = inspectGitArguments(args);
  if (args[globals.length] !== "commit") return [];
  const rest = args.slice(globals.length + 1);
  const separator = rest.indexOf("--");
  return separator === -1 ? [] : rest.slice(separator + 1);
}

function readGitWrapperConfig(root: string): SpecDojoConfig {
  const configPath = join(root, ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) throw new Error(`No config found: ${configPath}`);
  const config = JSON.parse(readFileSync(configPath, "utf8")) as SpecDojoConfig;
  if (config?.version !== 1 || !config.projects || typeof config.projects !== "object") {
    throw new Error(`Invalid SpecDojo config: ${configPath}`);
  }
  return config;
}

export function gitProjectId(config: SpecDojoConfig, projectOption?: string): string | undefined {
  return (
    projectOption ||
    process.env.SPECDOJO_PROJECT ||
    config.current_project ||
    Object.keys(config.projects)[0]
  );
}

// Avoid loading .env: a transparent Git wrapper must not alter the caller's credentials or env.
export function gitExecutionPath(root: string, projectOption?: string): string {
  const config = readGitWrapperConfig(root);
  const projectId = gitProjectId(config, projectOption);
  const project = projectId === undefined ? undefined : config.projects[projectId];
  if (!project || typeof project !== "object") throw new Error(`Unknown project: ${projectId}`);
  return resolve(root, getProjectExecutionPath(project));
}

// 設定があり、選んだ project を宣言しているか。プロダクトリポジトリの設定は `projects` が空のことがある。
function declaresGitProject(root: string, projectOption?: string): boolean {
  if (!existsSync(join(root, ".specdojo", "specdojo.config.json"))) return false;
  const config = readGitWrapperConfig(root);
  const projectId = gitProjectId(config, projectOption);
  return projectId !== undefined && typeof config.projects[projectId] === "object";
}

function gitRoot(globals: string[], cwd: string): string {
  const result = spawnSync("git", [...globals, "rev-parse", "--show-toplevel"], {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(result.stderr.trim() || "Unable to resolve Git worktree");
  return result.stdout.trim();
}

// `-C` の先の設定がその project を宣言していればその設定（同じリポジトリの worktree を指す従来の
// 使い方）を使う。設定が無い、または project を宣言しない（`projects` が空のプロダクトリポジトリ）
// ときは、コマンドを打った作業ツリーの設定を使う（PJR-9E1F・PJR-4FZY SPL-08）。
export function resolveGitExecutionPath(
  globals: string[],
  cwd: string,
  projectOption?: string,
): string {
  const targetRoot = gitRoot(globals, cwd);
  if (globals.length === 0) return gitExecutionPath(targetRoot, projectOption);
  if (declaresGitProject(targetRoot, projectOption)) {
    return gitExecutionPath(targetRoot, projectOption);
  }
  const callerRoot = gitRoot([], cwd);
  return gitExecutionPath(callerRoot, projectOption);
}

export function unlockedGitWarning(
  executionPath: string,
  env: NodeJS.ProcessEnv,
): string | undefined {
  const locksDir = join(executionPath, "exec", ".locks");
  const runActive =
    isLiveLock(join(locksDir, "exec-run.lock")) ||
    livePoolHolders(join(locksDir, "exec-run-join")).length > 0;
  if (!runActive) return undefined;
  const tokens = new Set((env[GIT_LOCK_TOKENS_ENV] ?? "").split(","));
  const held = livePoolHolders(registerLifecyclePoolPath(executionPath)).some(
    (slot) => slot.owner && tokens.has(slot.owner.token),
  );
  return held
    ? undefined
    : "[specdojo] warning: exec run is active; use specdojo git -- commit ... to serialize with runner integration.\n";
}

export function runGitChild(
  args: string[],
  cwd: string,
  needsLock: boolean,
  // Receives stdout and stderr instead of the terminal; stdin is closed.
  onOutput?: (chunk: Buffer) => void,
): Promise<number> {
  return new Promise((resolveExit, reject) => {
    const env = { ...gitEnvironment(), ...(needsLock ? {} : { GIT_OPTIONAL_LOCKS: "0" }) };
    const child = spawn("git", args, {
      cwd,
      env,
      stdio: onOutput ? ["ignore", "pipe", "pipe"] : "inherit",
    });
    if (onOutput) {
      child.stdout?.on("data", onOutput);
      child.stderr?.on("data", onOutput);
    }
    // Keep the lifecycle lock until Git (including hooks) exits, even when the wrapper is signalled.
    const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"] as const;
    const handlers = signals.map((signal) => () => {
      child.kill(signal);
    });
    signals.forEach((signal, index) => process.on(signal, handlers[index]));
    const cleanup = (): void => {
      signals.forEach((signal, index) => process.off(signal, handlers[index]));
    };
    child.once("error", (error) => {
      cleanup();
      reject(error);
    });
    child.once("close", (code, signal) => {
      cleanup();
      resolveExit(code ?? (signal ? 128 + osConstants.signals[signal] : 1));
    });
  });
}

export async function runSerializedGit(
  args: string[],
  options: { cwd?: string; project?: string } = {},
): Promise<number> {
  if (args.length === 0) throw new Error("Usage: specdojo git [--project <id>] -- <git arguments>");
  const cwd = options.cwd ?? process.cwd();
  // Check before resolving config/locks, and before the first Git process.
  if (isAgentRoleEnvironment()) {
    const refusal = agentGitRefusal(args);
    if (refusal) throw new Error(refusal);
    const { globals } = inspectGitArguments(args);
    const [target] = gitLocations(globals);
    const location =
      target === undefined
        ? undefined
        : resolveAgentReadLocation(target, { cwd, project: options.project });
    if (location && "refused" in location) throw new Error(refused(location.refused));
    const outside = agentDiffPathRefusal(args, location?.path ?? cwd);
    if (outside) throw new Error(outside);
    if (location) {
      // 確かめた実体のパスで起動する。ここまで来るのは読み取りだけなので、ロックは取らない。
      const checked = [...args];
      checked[globals.indexOf("-C") + 1] = location.path;
      return runGitChild(checked, cwd, false);
    }
  }
  const { globals, needsLock } = inspectGitArguments(args);
  if (!needsLock) return runGitChild(args, cwd, false);
  const executionPath = resolveGitExecutionPath(globals, cwd, options.project);
  const mutex = new CrossProcessMutex(
    registerLifecyclePoolPath(executionPath),
    {
      actor: "specdojo-git",
      label: "git write",
    },
    {
      onWait: () =>
        process.stderr.write("Waiting for the exec-lifecycle lock held by another operation\n"),
    },
  );
  const pathspecs = commitPathspecs(args);
  return mutex.runExclusive(async () => {
    const code = await runGitChild(args, cwd, true);
    if (code !== 0 || pathspecs.length === 0) return code;
    const restored = restoreIndexAfterPathspecCommit(cwd, pathspecs, globals);
    if (restored.length > 0) {
      process.stderr.write(
        `[specdojo] restored hook-formatted paths left in the index after commit: ${restored.join(", ")}\n`,
      );
    }
    return code;
  });
}

/** `specdojo git` に渡されたオプション。 */
export type GitCommandOptions = { project?: string; warnUnlocked?: boolean; allProjects?: boolean };

/** `specdojo git` の本体。`--warn-unlocked` の警告か、lifecycle lock の下での Git の実行を行う。 */
export async function runGitCommand(args: string[], options: GitCommandOptions): Promise<void> {
  try {
    if (options.allProjects && !options.warnUnlocked) {
      throw new Error("--all-projects requires --warn-unlocked");
    }
    if (options.warnUnlocked) {
      const root = specdojoRootDir();
      // The Git wrapper deliberately does not load .env, including for repository-wide warnings.
      const projects = options.allProjects
        ? localProjectIds(
            JSON.parse(
              readFileSync(join(root, ".specdojo/specdojo.config.json"), "utf8"),
            ) as SpecDojoConfig,
          )
        : [options.project];
      for (const project of projects) {
        const warning = unlockedGitWarning(gitExecutionPath(root, project), process.env);
        if (warning) process.stderr.write(warning);
      }
    } else {
      process.exitCode = await runSerializedGit(args, options);
    }
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = options.warnUnlocked ? 0 : 1;
  }
}

// 導入の前提を確かめる `specdojo doctor`（PJR-GA72）。
//
// 環境のパターン（Dev Container か手元か、tmux を使うか）ごとに、要るコマンドとその状態を確かめ、
// 足りないものと入れ方を出す。必須のものが足りないときは終了コード 1 にする。
// コマンドの実行は差し替えられるようにし、判定は単体テストで確かめる。

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { legacyExecConfigProblems } from "../exec/agent-config.js";
import { execTranslator } from "../exec/messages/index.js";
import { detectHostOs, hostOsLabel, type HostOs } from "../init/environment.js";
import {
  defaultNoticeSource,
  evaluateRepositoryNotices,
  loadConfigForNotices,
} from "../notice/command.js";
import { pendingNotices, type NoticeEvaluation } from "../notice/notice.js";
import { loadNodePty, NODE_PTY_FIX_HINT } from "../orchestrator/attach.js";
import { gitBashProblem, resolveGitBash, type GitBashOptions } from "../shared/git-bash.js";
import { gitVersionBelow, PRODUCT_INTEGRATION_MIN_GIT } from "../shared/git-version.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { specdojoPackageRootDir, specdojoPackageVersion } from "../shared/package-paths.js";
import { platformSpawn, platformSpawnOptions } from "../shared/platform-spawn.js";
import {
  distributedFilesStatus,
  type DistributedFilesStatus,
} from "../update/distributed-status.js";
import { collectRegisterInboxEntries, REGISTER_INBOX_VIEW } from "../register/inbox.js";
import { loadRegisterItems, resolveRegisterPaths } from "../register/register.js";
import {
  getOutputLocale,
  getProjectExecutionPath,
  getProjectRepos,
  loadConfig,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";

export type CheckStatus = "ok" | "missing" | "warn" | "info";

export type DoctorCheck = {
  name: string;
  status: CheckStatus;
  detail: string;
  /** 足りないときの入れ方。 */
  hint?: string;
};

export type DoctorOptions = {
  devcontainer?: boolean;
  tmux?: boolean;
};

export type CommandRunner = (command: string, args: string[]) => string | undefined;

export type DoctorContext = {
  run: CommandRunner;
  os: HostOs;
  cwd: string;
  insideContainer: boolean;
  nodeVersion: string;
};

const MIN_NODE = [22, 17] as const;
const AGENT_CLIS = ["claude", "codex", "opencode", "copilot", "agy"] as const;

const defaultRunner: CommandRunner = (command, args) => {
  const invocation = platformSpawn(command, args);
  const result = spawnSync(invocation.command, invocation.args, {
    encoding: "utf8",
    timeout: 15_000,
    ...platformSpawnOptions(invocation),
  });
  if (result.error || result.status !== 0) return undefined;
  return `${result.stdout ?? ""}`.trim() || `${result.stderr ?? ""}`.trim();
};

export function defaultDoctorContext(): DoctorContext {
  return {
    run: defaultRunner,
    os: detectHostOs(),
    cwd: process.cwd(),
    insideContainer:
      existsSync("/.dockerenv") ||
      !!process.env.REMOTE_CONTAINERS ||
      !!process.env.CODESPACES ||
      !!process.env.DEVCONTAINER,
    nodeVersion: process.versions.node,
  };
}

function firstLine(value: string): string {
  return value.split(/\r?\n/u)[0]?.trim() ?? "";
}

function nodeVersionOk(version: string): boolean {
  const [major = 0, minor = 0] = version.split(".").map((part) => Number.parseInt(part, 10));
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

function installHint(os: HostOs, tool: "git" | "tmux" | "docker"): string {
  if (tool === "docker") {
    return os === "macos" || os === "wsl"
      ? "Install Docker Desktop (on WSL, enable the WSL integration)."
      : "Install Docker Engine and add your user to the docker group.";
  }
  return os === "macos" ? `brew install ${tool}` : `sudo apt install ${tool}`;
}

export function runDoctorChecks(options: DoctorOptions, context: DoctorContext): DoctorCheck[] {
  const { run, os } = context;
  const checks: DoctorCheck[] = [];

  checks.push({
    name: "environment",
    status: "info",
    detail: context.insideContainer
      ? `inside a container on ${hostOsLabel(os)}`
      : `${hostOsLabel(os)} (not in a container)`,
  });

  checks.push(
    nodeVersionOk(context.nodeVersion)
      ? { name: "node", status: "ok", detail: `v${context.nodeVersion}` }
      : {
          name: "node",
          status: "missing",
          detail: `v${context.nodeVersion} (needs >= ${MIN_NODE.join(".")})`,
          hint: "Install Node.js 22.17 or later (e.g. with nvm or the official installer).",
        },
  );

  const git = run("git", ["--version"]);
  if (!git) {
    checks.push({
      name: "git",
      status: "missing",
      detail: "not found",
      hint: installHint(os, "git"),
    });
  } else {
    checks.push({ name: "git", status: "ok", detail: firstLine(git) });
    for (const key of ["user.name", "user.email"]) {
      const value = run("git", ["config", "--get", key]);
      checks.push(
        value
          ? { name: `git ${key}`, status: "ok", detail: "set" }
          : {
              name: `git ${key}`,
              status: "missing",
              detail: "not set",
              hint: `git config --global ${key} "<your ${key === "user.name" ? "name" : "email"}>"`,
            },
      );
    }
  }

  const agents = AGENT_CLIS.filter((cli) => run(cli, ["--version"]) !== undefined);
  checks.push(
    agents.length > 0
      ? { name: "agent CLI", status: "ok", detail: agents.join(", ") }
      : {
          name: "agent CLI",
          status: "missing",
          detail: `none of ${AGENT_CLIS.join(", ")} found`,
          hint: "Install at least one agent CLI (e.g. npm install -g @anthropic-ai/claude-code or @openai/codex) and log in.",
        },
  );

  if (options.devcontainer && !context.insideContainer) {
    const docker = run("docker", ["--version"]);
    checks.push(
      docker
        ? { name: "docker", status: "ok", detail: firstLine(docker) }
        : {
            name: "docker",
            status: "missing",
            detail: "not found",
            hint: installHint(os, "docker"),
          },
    );
    const devcontainerCli = run("devcontainer", ["--version"]);
    checks.push(
      devcontainerCli
        ? { name: "devcontainer CLI", status: "ok", detail: firstLine(devcontainerCli) }
        : {
            name: "devcontainer CLI",
            status: options.tmux ? "missing" : "warn",
            detail: "not found",
            hint: "npm install -g @devcontainers/cli (needed to start the container from the tmux host script; VS Code users can open the container without it).",
          },
    );
  }

  if (options.tmux && !(options.devcontainer && context.insideContainer)) {
    const tmux = run("tmux", ["-V"]);
    checks.push(
      tmux
        ? { name: "tmux", status: "ok", detail: firstLine(tmux) }
        : {
            name: "tmux",
            status: "missing",
            detail: "not found",
            hint: installHint(os, "tmux"),
          },
    );
  }

  if (os === "wsl" && context.cwd.startsWith("/mnt/")) {
    checks.push({
      name: "WSL path",
      status: "warn",
      detail: `${context.cwd} is on the Windows file system`,
      hint: "Move the repository under your Linux home (e.g. ~/src) for speed and file permissions.",
    });
  }

  return checks;
}

/**
 * 当てはまる移行のお知らせを、project ごとの警告として示す（PJR-XDAY）。
 * 前提の不足ではないため、終了コードは変えない。起票済みと当てはまらないものは出さない。
 */
export function noticeDoctorChecks(evaluations: readonly NoticeEvaluation[]): DoctorCheck[] {
  return pendingNotices(evaluations).map(({ projectId, notice }) => ({
    name: `notice ${projectId}`,
    status: "warn",
    detail: `${notice.id}: ${notice.title}`,
    hint: `npx specdojo notice apply --project ${projectId} --dry-run, then without --dry-run to file it as a todo`,
  }));
}

/**
 * 設定が検査で止まるとき（0.19.0 で外した `register_sync` など）に、原因と直し方を示す
 * （PJR-0FSB）。他の検査は止めず、欠けた前提として終了コードを 1 にする。
 */
export function configDoctorChecks(configError: Error | undefined): DoctorCheck[] {
  if (!configError) return [];
  return [
    {
      name: "config",
      status: "missing",
      detail: "cannot load .specdojo/specdojo.config.json",
      hint: configError.message.replace(/\n/gu, "\n         "),
    },
  ];
}

/**
 * 0.19.0 で読まなくなった置き場に残る agent の設定（`.specdojo/exec-agent.yaml`、exec strategy の
 * `rate_limit_policy`）を、移す先とともに示す（PJR-0FSB）。exec run はこの設定があると止まる。
 */
export function legacyExecConfigDoctorChecks(
  repoRoot: string,
  config: SpecDojoConfig | null,
): DoctorCheck[] {
  const executionPaths = Object.values(config?.projects ?? {}).map((project) =>
    resolve(repoRoot, getProjectExecutionPath(project)),
  );
  const problems = new Set(legacyExecConfigProblems(repoRoot));
  for (const executionPath of executionPaths) {
    for (const problem of legacyExecConfigProblems(repoRoot, executionPath)) problems.add(problem);
  }
  return [...problems].map((problem) => ({
    name: "agent settings",
    status: "missing",
    detail: "settings left where specdojo no longer reads them",
    hint: problem,
  }));
}

/**
 * `repos` を持つ project があるのに、プロダクトの統合に要る版より git が古いことを示す（PJR-CEG0）。
 * exec run と exec resume は同じ条件で始める前に止まる。
 */
export function gitForReposDoctorChecks(
  config: SpecDojoConfig | null,
  gitVersion: string | undefined,
): DoctorCheck[] {
  const usesRepos = Object.values(config?.projects ?? {}).some(
    (project) => getProjectRepos(project).length > 0,
  );
  const current = usesRepos && gitVersionBelow(gitVersion ?? "", PRODUCT_INTEGRATION_MIN_GIT);
  if (!current) return [];
  const t = execTranslator(getOutputLocale(config));
  return [
    {
      name: "git for repos",
      status: "missing",
      detail: `${current} (needs >= ${PRODUCT_INTEGRATION_MIN_GIT})`,
      hint: t("git.tooOldForRepos", { required: PRODUCT_INTEGRATION_MIN_GIT, current }),
    },
  ];
}

/**
 * Windows で agent のコマンドを動かす Git Bash があるかを示す（PJR-GPHK）。exec run は同じ判定で
 * 始める前に止まる。Windows 以外では行を出さない。
 */
export function gitBashDoctorChecks(options: GitBashOptions, locale?: OutputLocale): DoctorCheck[] {
  if ((options.platform ?? process.platform) !== "win32") return [];
  const problem = gitBashProblem({ ...options, locale });
  return [
    problem
      ? { name: "Git Bash", status: "missing", detail: "bash.exe cannot be used", hint: problem }
      : { name: "Git Bash", status: "ok", detail: resolveGitBash(options).path ?? "" },
  ];
}

function collectConfigChecks(run: CommandRunner): DoctorCheck[] {
  const repoRoot = specdojoRootDir();
  try {
    const { config, configError } = loadConfigForNotices(repoRoot);
    return [
      ...configDoctorChecks(configError),
      ...legacyExecConfigDoctorChecks(repoRoot, config),
      ...gitForReposDoctorChecks(config, run("git", ["--version"])),
    ];
  } catch (error) {
    return configDoctorChecks(error instanceof Error ? error : new Error(String(error)));
  }
}

function collectNoticeChecks(): DoctorCheck[] {
  try {
    return noticeDoctorChecks(evaluateRepositoryNotices(specdojoRootDir(), defaultNoticeSource()));
  } catch (error) {
    return [
      {
        name: "notices",
        status: "warn",
        detail: `cannot evaluate migration notices: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }
}

/**
 * 設定の各 project の受信箱（`register build` が `generated/pjr-inbox.md` を作る判定と同じ
 * `collectRegisterInboxEntries`）に項目があれば、project ごとに 1 行の注意を出す（PJR-5425）。
 * 0 件の project は出さない。
 */
export function inboxDoctorChecks(projectIds: readonly string[]): DoctorCheck[] {
  const checks: DoctorCheck[] = [];
  for (const projectId of projectIds) {
    try {
      const paths = resolveRegisterPaths({ project: projectId });
      const count = collectRegisterInboxEntries(paths, loadRegisterItems(paths)).length;
      if (count === 0) continue;
      checks.push({
        name: `inbox ${projectId}`,
        status: "warn",
        detail: `${count} item(s) from other projects are not triaged yet`,
        hint: `read ${REGISTER_INBOX_VIEW} (npx specdojo register build --project ${projectId}), then start, file a question, or reject each item`,
      });
    } catch {
      // 登録簿を読めない project は、受信箱の注意を出さずに他の検査を続ける。
    }
  }
  return checks;
}

function collectInboxChecks(): DoctorCheck[] {
  try {
    const { config } = loadConfig(specdojoRootDir());
    return inboxDoctorChecks(Object.keys(config?.projects ?? {}));
  } catch {
    return [];
  }
}

/**
 * 配った写し（skill・agent 定義・lefthook.yml など）が、入っている版の原本と違えば 1 行で知らせる
 * （PJR-YZEV）。前提の不足ではないため、終了コードは変えない。違いが無ければ出さない。
 */
export function distributedFilesDoctorChecks(
  status: Pick<DistributedFilesStatus, "candidates" | "unchanged" | "edited" | "unknown">,
  version: string,
): DoctorCheck[] {
  if (status.candidates.length === 0) return [];
  return [
    {
      name: "distributed files",
      status: "warn",
      detail: `${status.candidates.length} file(s) differ from specdojo ${version} (${status.unchanged} unchanged since distributed, ${status.edited} edited locally, ${status.unknown} of unknown origin)${status.candidates
        .filter((candidate) => candidate.reviewReason)
        .map((candidate) => `; ${candidate.entry.destinationRelPath}: ${candidate.reviewReason}`)
        .join("")}`,
      hint:
        status.unchanged > 0
          ? "npx specdojo update --files-only --apply-unmodified updates the unchanged copies; npx specdojo update --files-only reviews each file"
          : "npx specdojo update --files-only reviews each file",
    },
  ];
}

async function collectDistributedFilesChecks(): Promise<DoctorCheck[]> {
  try {
    const status = await distributedFilesStatus(specdojoRootDir(), specdojoPackageRootDir());
    return distributedFilesDoctorChecks(status, specdojoPackageVersion());
  } catch (error) {
    return [
      {
        name: "distributed files",
        status: "warn",
        detail: `cannot compare distributed files: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }
}

/**
 * `orchestrator attach` の通知に要る `node-pty` を読めるか確かめる（PJR-V01A）。
 * `optionalDependencies` のため、読めなくても警告にとどめ、終了コードは変えない。
 */
export async function nodePtyDoctorCheck(
  loadPty: () => Promise<unknown> = loadNodePty,
): Promise<DoctorCheck> {
  try {
    await loadPty();
    return { name: "node-pty", status: "ok", detail: "loadable" };
  } catch {
    return {
      name: "node-pty",
      status: "warn",
      detail: "cannot be loaded; orchestrator attach will not notify register changes",
      hint: NODE_PTY_FIX_HINT,
    };
  }
}

const MARK: Record<CheckStatus, string> = { ok: "ok", missing: "NG", warn: "!!", info: "--" };

export function formatDoctorReport(checks: DoctorCheck[]): string {
  const width = Math.max(...checks.map((check) => check.name.length));
  const lines = checks.map((check) => {
    const head = `[${MARK[check.status]}] ${check.name.padEnd(width)}  ${check.detail}`;
    return check.hint && check.status !== "ok" ? `${head}\n      -> ${check.hint}` : head;
  });
  const missing = checks.filter((check) => check.status === "missing").length;
  lines.push(
    missing === 0
      ? "All required prerequisites are in place."
      : `${missing} required prerequisite(s) are missing.`,
  );
  return `${lines.join("\n")}\n`;
}

/** `specdojo doctor` の本体。検査の結果を出力し、欠けた前提があれば終了コードを 1 にする。 */
export async function runDoctorCommand(options: DoctorOptions): Promise<void> {
  const context = defaultDoctorContext();
  const checks = [
    ...runDoctorChecks(options, context),
    ...gitBashDoctorChecks({}),
    await nodePtyDoctorCheck(),
    ...collectConfigChecks(context.run),
    ...collectNoticeChecks(),
    ...(await collectDistributedFilesChecks()),
    ...collectInboxChecks(),
  ];
  process.stdout.write(formatDoctorReport(checks));
  if (checks.some((check) => check.status === "missing")) process.exitCode = 1;
}

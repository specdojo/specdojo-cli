// 導入の前提を確かめる `specdojo doctor`（PJR-GA72）。
//
// 環境のパターン（Dev Container か手元か、tmux を使うか）ごとに、要るコマンドとその状態を確かめ、
// 足りないものと入れ方を出す。必須のものが足りないときは終了コード 1 にする。
// コマンドの実行は差し替えられるようにし、判定は単体テストで確かめる。

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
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
import {
  AGENT_CLI_CREDENTIAL_NAMES,
  AGENT_CLI_EXECUTABLES,
  agentCliInstallHint,
  isAgentCliProvider,
} from "../shared/agent-cli.js";
import { docsSiteUrl } from "../shared/docs-site.js";
import { envFileNames } from "../shared/env-file.js";
import { gitBashProblem, resolveGitBash, type GitBashOptions } from "../shared/git-bash.js";
import { gitVersionBelow, PRODUCT_INTEGRATION_MIN_GIT } from "../shared/git-version.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { specdojoPackageRootDir, specdojoPackageVersion } from "../shared/package-paths.js";
import {
  platformSpawn,
  platformSpawnOptions,
  resolveWindowsCommand,
} from "../shared/platform-spawn.js";
import {
  distributedFilesStatus,
  type DistributedFilesStatus,
} from "../update/distributed-status.js";
import { collectRegisterInboxEntries, REGISTER_INBOX_VIEW } from "../register/inbox.js";
import { loadRegisterItems, resolveRegisterPaths } from "../register/register.js";
import { ORCHESTRATOR_NPM_SCRIPTS } from "../shared/provider-scaffold.js";
import { ensureGitattributes } from "../shared/specdojo-gitattributes.js";
import {
  defaultConfigPath,
  getOutputLocale,
  getProjectExecutionPath,
  getProjectRepos,
  loadConfig,
  readConfigUnvalidated,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { resolveWorktreeBase } from "../shared/worktree-base.js";
import { worktreeBaseProblem, type WorktreeBaseProbe } from "../shared/worktree-base-access.js";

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
  /** package.json の `orchestrator launch`・`attach` の script が使う provider。無ければ CLI はどれか 1 つで足りる。 */
  orchestratorProviders?: string[];
  /** 入れ方の案内の言語。省くと英語。 */
  locale?: OutputLocale;
};

const MIN_NODE = [22, 17] as const;
const AGENT_CLIS = ["claude", "codex", "opencode", "copilot", "agy"] as const;

/**
 * 検査のコマンドを起動する形。Windows では PATH の実体を先に引き、`agy.cmd` のように既知の shim の一覧に
 * 無い名前と、`claude.exe` のような実行ファイルを、それぞれに合う形で起動する。
 */
export function doctorInvocation(
  command: string,
  args: string[],
  options: Parameters<typeof resolveWindowsCommand>[1] = {},
): ReturnType<typeof platformSpawn> {
  return platformSpawn(resolveWindowsCommand(command, options), args, options);
}

const defaultRunner: CommandRunner = (command, args) => {
  const invocation = doctorInvocation(command, args);
  const result = spawnSync(invocation.command, invocation.args, {
    encoding: "utf8",
    timeout: 15_000,
    ...platformSpawnOptions(invocation),
  });
  if (result.error || result.status !== 0) return undefined;
  return `${result.stdout ?? ""}`.trim() || `${result.stderr ?? ""}`.trim();
};

/** package.json の `orchestrator launch`・`attach` の script が使う provider の一覧（重複なし）。 */
export function orchestratorScriptProviders(packageJson: unknown): string[] {
  const scripts = (packageJson as { scripts?: unknown } | null | undefined)?.scripts;
  if (!scripts || typeof scripts !== "object") return [];
  const providers = new Set<string>();
  for (const script of Object.values(scripts) as unknown[]) {
    if (typeof script !== "string" || !/\borchestrator\s+(?:launch|attach)\b/u.test(script))
      continue;
    const provider = /--provider(?:=|\s+)["']?([\w-]+)/u.exec(script)?.[1];
    if (provider) providers.add(provider);
  }
  return [...providers].sort();
}

function configuredOrchestratorProviders(): string[] {
  try {
    const manifestPath = join(specdojoRootDir(), "package.json");
    return orchestratorScriptProviders(JSON.parse(readFileSync(manifestPath, "utf8")));
  } catch {
    // package.json が無い、または読めないときは、今までどおりどれか 1 つの CLI を求める。
    return [];
  }
}

export function defaultDoctorContext(): DoctorContext {
  return {
    orchestratorProviders: configuredOrchestratorProviders(),
    locale: getOutputLocale(readConfigUnvalidated()),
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

function installHint(
  os: HostOs,
  tool: "git" | "tmux" | "docker",
  locale: OutputLocale = DEFAULT_SCAFFOLD_LOCALE,
): string {
  if (tool === "docker") {
    return os === "macos" || os === "wsl"
      ? "Install Docker Desktop (on WSL, enable the WSL integration)."
      : "Install Docker Engine and add your user to the docker group.";
  }
  if (os === "macos") return `brew install ${tool}`;
  const t = sharedTranslator(locale);
  if (os === "windows") {
    return t(tool === "git" ? "doctor.install.windowsGit" : "doctor.install.windowsTmux");
  }
  return t("doctor.install.linux", { tool });
}

/**
 * agent CLI の検査。package.json の script が使う provider があれば、その CLI を求める。別の CLI だけが
 * 入った環境で「準備済み」と言わないためで、コンテナの中で起動する構成のホストでは警告にとどめる。
 */
function agentCliCheck(options: DoctorOptions, context: DoctorContext): DoctorCheck {
  const name = "agent CLI";
  const installed: string[] = AGENT_CLIS.filter(
    (cli) => context.run(cli, ["--version"]) !== undefined,
  );
  const found = installed.join(", ");
  const selected = (context.orchestratorProviders ?? []).filter(isAgentCliProvider);
  const missing = selected.filter(
    (provider) => !installed.includes(AGENT_CLI_EXECUTABLES[provider]),
  );
  if (installed.length > 0 && missing.length === 0) return { name, status: "ok", detail: found };
  if (selected.length === 0) {
    return {
      name,
      status: "missing",
      detail: `none of ${AGENT_CLIS.join(", ")} found`,
      hint: "Install at least one agent CLI (e.g. npm install -g @anthropic-ai/claude-code or @openai/codex) and log in.",
    };
  }
  const locale = context.locale ?? DEFAULT_SCAFFOLD_LOCALE;
  const t = sharedTranslator(locale);
  const commands = missing.map((provider) => AGENT_CLI_EXECUTABLES[provider]).join(", ");
  const runsInContainer = options.devcontainer === true && !context.insideContainer;
  const usable = missing.length < selected.length || (runsInContainer && installed.length > 0);
  return {
    name,
    status: usable ? "warn" : "missing",
    detail: found
      ? t("doctor.agentCli.partial", { found, missing: commands })
      : t("doctor.agentCli.missing", { missing: commands }),
    hint: t("doctor.agentCli.unusedHint", { install: agentCliInstallHint(missing, locale) }),
  };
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
      hint: installHint(os, "git", context.locale),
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

  checks.push(agentCliCheck(options, context));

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
            hint: installHint(os, "tmux", context.locale),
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
 * worktree の置き場（各 project の `worktree_base`）に書けないときに、原因と直し方を示す
 * （PJR-T7VV）。worktree を使わない実行は動くため警告にとどめ、終了コードは変えない。
 */
export function worktreeBaseDoctorChecks(
  repoRoot: string,
  config: SpecDojoConfig | null,
  probe?: WorktreeBaseProbe,
): DoctorCheck[] {
  const locale = getOutputLocale(config);
  const bases = Object.values(config?.projects ?? {}).map((project) =>
    resolveWorktreeBase(repoRoot, undefined, project.run?.worktree_base),
  );
  return [...new Set(bases)].flatMap((base): DoctorCheck[] => {
    const problem = worktreeBaseProblem(base, { locale, probe });
    if (!problem) return [];
    const { cause, hint } = problem;
    return [{ name: "worktree base", status: "warn", detail: cause, hint }];
  });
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

/**
 * リポジトリ直下の `.env` に、以前の版が取り込んでいた `SPECDOJO_` の設定か agent CLI の鍵の名前が
 * 残っていれば、読み込まなくなったことと移す先を示す。値は出さず、終了コードも変えない。
 */
export function envFileDoctorChecks(repoRoot: string, locale?: OutputLocale): DoctorCheck[] {
  const credentials = new Set(Object.values(AGENT_CLI_CREDENTIAL_NAMES).flat());
  const names = envFileNames(join(repoRoot, ".env")).filter(
    (name) => name.startsWith("SPECDOJO_") || credentials.has(name),
  );
  if (names.length === 0) return [];
  const t = sharedTranslator(locale);
  return [
    {
      name: ".env",
      status: "warn",
      detail: t("doctor.envFile.detail", { names: names.join(", ") }),
      hint: t("doctor.envFile.hint"),
    },
  ];
}

/** リポジトリに入っている docs-site が求める D2 CLI の版。docs-site が無ければ undefined。 */
function docsSiteD2Version(repoRoot: string): string | undefined {
  try {
    const source = join(repoRoot, "node_modules", "@specdojo", "docs-site", "src", "d2.mjs");
    return /D2_VERSION = "([^"]+)"/u.exec(readFileSync(source, "utf8"))?.[1];
  } catch {
    return undefined;
  }
}

/**
 * docs-site が入っているのに、求める版の D2 CLI が無いことを示す（PJR-QMJ9）。文書サイトを使わなければ
 * 困らないため警告にとどめ、終了コードは変えない。版が合うときと docs-site が無いときは行を出さない。
 */
export function d2DoctorChecks(
  repoRoot: string,
  context: Pick<DoctorContext, "run" | "insideContainer" | "locale">,
): DoctorCheck[] {
  const expected = docsSiteD2Version(repoRoot);
  if (!expected) return [];
  const output = context.run("d2", ["version"]);
  const actual = output === undefined ? undefined : firstLine(output).replace(/^v/u, "");
  if (actual === expected) return [];
  const t = sharedTranslator(context.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  const installable =
    context.insideContainer && existsSync(join(repoRoot, ".devcontainer", "install-d2.sh"));
  return [
    {
      name: "D2 CLI",
      status: "warn",
      detail: actual ? t("doctor.d2.mismatch", { actual, expected }) : t("doctor.d2.missing"),
      hint: t(installable ? "doctor.d2.containerHint" : "doctor.d2.hint", {
        version: expected,
        url: `https://github.com/d2lang/d2/releases/tag/v${expected}`,
      }),
    },
  ];
}

/**
 * `.gitattributes` に `config init` の求める行が無いことを示す（PJR-0JC2）。前に導入したリポジトリが
 * 対象で、`init` の前（設定のファイルが無い）は、これから作られるため行を出さない。
 */
export function gitattributesDoctorChecks(repoRoot: string, locale?: OutputLocale): DoctorCheck[] {
  if (!existsSync(defaultConfigPath(repoRoot))) return [];
  const { added, created } = ensureGitattributes(repoRoot, { dryRun: true });
  if (added.length === 0) return [];
  const t = sharedTranslator(locale);
  return [
    {
      name: ".gitattributes",
      status: "warn",
      detail: t(created ? "doctor.gitattributes.missing" : "doctor.gitattributes.incomplete", {
        lines: added.join(", "),
      }),
      hint: t("doctor.gitattributes.hint"),
    },
  ];
}

function packageScripts(repoRoot: string): Record<string, unknown> {
  try {
    const manifest = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
      scripts?: Record<string, unknown> | null;
    } | null;
    return manifest?.scripts ?? {};
  } catch {
    return {};
  }
}

const SETTINGS_OPTION = /(?:^|\s)--settings(?=[\s=]|$)/u;

function staleScriptReason(current: string, template: string): "shell" | "settings" | undefined {
  if (/\$\(\s*cat\s/u.test(current)) return "shell";
  if (SETTINGS_OPTION.test(template) && !SETTINGS_OPTION.test(current)) return "settings";
  return undefined;
}

/**
 * `config scaffold` が上書きしない `orch:*` の script のうち、古い形のものを、今の雛形の行とともに示す
 * （PJR-0JC2）。利用者が足した引数と、雛形に無い名前の script は見ない。
 */
export function orchestratorScriptDoctorChecks(
  repoRoot: string,
  locale?: OutputLocale,
): DoctorCheck[] {
  const scripts = packageScripts(repoRoot);
  const lastName = Object.keys(scripts).at(-1);
  const t = sharedTranslator(locale);
  return Object.entries(ORCHESTRATOR_NPM_SCRIPTS).flatMap(([provider, templates]) =>
    (["shell", "settings"] as const).flatMap((reason): DoctorCheck[] => {
      const stale = Object.entries(templates).filter(([name, template]) => {
        const current = Object.hasOwn(scripts, name) ? scripts[name] : undefined;
        return typeof current === "string" && staleScriptReason(current, template) === reason;
      });
      if (stale.length === 0) return [];
      // 元の行と置き換えるだけで JSON が壊れないよう、最後の script のほかは行末にコンマを付ける。
      const lines = stale.map(
        ([name, template]) =>
          `${JSON.stringify(name)}: ${JSON.stringify(template)}${name === lastName ? "" : ","}`,
      );
      return [
        {
          name: "orch scripts",
          status: "warn",
          detail: t(`doctor.orchScripts.${reason}`, {
            names: stale.map(([name]) => name).join(", "),
          }),
          hint: [t("doctor.orchScripts.hint", { provider }), ...lines].join("\n         "),
        },
      ];
    }),
  );
}

function collectConfigChecks(run: CommandRunner): DoctorCheck[] {
  const repoRoot = specdojoRootDir();
  try {
    const { config, configError } = loadConfigForNotices(repoRoot);
    return [
      ...configDoctorChecks(configError),
      ...legacyExecConfigDoctorChecks(repoRoot, config),
      ...gitForReposDoctorChecks(config, run("git", ["--version"])),
      ...worktreeBaseDoctorChecks(repoRoot, config),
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
  status: Pick<DistributedFilesStatus, "candidates" | "unchanged" | "edited" | "unknown"> &
    Partial<Pick<DistributedFilesStatus, "added">>,
  version: string,
): DoctorCheck[] {
  if (status.candidates.length === 0) return [];
  const added = status.added ?? 0;
  return [
    {
      name: "distributed files",
      status: "warn",
      detail: `${status.candidates.length} file(s) differ from specdojo ${version} or are missing (${status.unchanged} unchanged since distributed, ${status.edited} edited locally, ${added} new and not yet added, ${status.unknown} of unknown origin)${status.candidates
        .filter((candidate) => candidate.reviewReason)
        .map((candidate) => `; ${candidate.entry.destinationRelPath}: ${candidate.reviewReason}`)
        .join("")}`,
      hint:
        status.unchanged > 0 || added > 0
          ? "npx specdojo update --files-only --apply-unmodified updates the unchanged copies and adds the new files; npx specdojo update --files-only reviews each file"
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

/** 検査の結果を画面の文にする。必須の不足があるときだけ、最後の行で環境の準備ガイドを案内する。 */
export function formatDoctorReport(
  checks: DoctorCheck[],
  locale: OutputLocale = DEFAULT_SCAFFOLD_LOCALE,
): string {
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
  if (missing > 0) {
    const url = docsSiteUrl("guides/environment-setup-guide", locale);
    lines.push(sharedTranslator(locale)("doctor.setupGuide", { url }));
  }
  return `${lines.join("\n")}\n`;
}

/** `specdojo doctor` の本体。検査の結果を出力し、欠けた前提があれば終了コードを 1 にする。 */
export async function runDoctorCommand(options: DoctorOptions): Promise<void> {
  const context = defaultDoctorContext();
  const checks = [
    ...runDoctorChecks(options, context),
    ...gitBashDoctorChecks({}),
    await nodePtyDoctorCheck(),
    ...d2DoctorChecks(specdojoRootDir(), context),
    ...collectConfigChecks(context.run),
    ...envFileDoctorChecks(specdojoRootDir(), context.locale),
    ...gitattributesDoctorChecks(specdojoRootDir(), context.locale),
    ...orchestratorScriptDoctorChecks(specdojoRootDir(), context.locale),
    ...collectNoticeChecks(),
    ...(await collectDistributedFilesChecks()),
    ...collectInboxChecks(),
  ];
  process.stdout.write(formatDoctorReport(checks, context.locale));
  if (checks.some((check) => check.status === "missing")) process.exitCode = 1;
}

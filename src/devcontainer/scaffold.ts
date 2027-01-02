import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import * as path from "node:path";
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser";
import {
  DISTRIBUTED_FILES_PATH,
  packageVersionAt,
  recordMatchingDistributedFiles,
} from "../shared/distributed-files.js";
import { reportProvidersMissingFromContainer } from "../shared/container-providers.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  decidedTimeZone,
  devcontainerTimeZone,
  formatTimeZoneReport,
} from "../shared/host-time-zone.js";
import { defaultWorktreeBase, readConfigUnvalidated } from "../shared/specdojo-config.js";
import { DEFAULT_WORKTREE_BASE } from "../shared/worktree-base.js";
import {
  chooseHostPort,
  CONTAINER_DOCS_PORT,
  docsAppPort,
  OPEN_DOCS_APP_PORT,
  type HostPortDecision,
  type HostPortEnvironment,
} from "./host-port.js";
import { devcontainerTranslator, type DevcontainerTranslator } from "./messages/index.js";

export interface RunDevcontainerScaffoldOptions {
  packageRoot: string;
  repoRoot: string;
  workspaceName?: string;
  preset?: string;
  providers: string[];
  editors: string[];
  ollama: boolean;
  cron: boolean;
  tmux: boolean;
  force: boolean;
  dryRun: boolean;
  /**
   * `run.worktree_base` of the project. Omitted means the value `devcontainerWorktreeBase` picks
   * from `.specdojo/specdojo.config.json` of `repoRoot`.
   */
  worktreeBase?: string;
  /**
   * `TZ` of the container, or null for none. Omitted means the value `devcontainerTimeZone` picks
   * from the config of `repoRoot`, which is then reported on the screen.
   */
  timeZone?: string | null;
  /**
   * Fixed host port of the docs site. When omitted, `runDevcontainerScaffold` keeps the fixed port of
   * the current file, and otherwise the port is left open until the container is created.
   */
  hostPort?: number;
  /** What the check of the host port asks the machine (replaced by tests). */
  hostPortEnvironment?: HostPortEnvironment;
  /** Language of the screen text and the comments in ssh-config.sample (`output_locale`). */
  locale?: OutputLocale;
}

/** First line of the post-create step that prepares the workspace volumes and dependencies. */
const POST_CREATE_DEPENDENCY_ANCHOR = "# Workspace volumes and dependencies";
/** Placeholder in post-create.sh for the container path of the exec worktree volume. */
const POST_CREATE_WORKTREE_DIR_PLACEHOLDER = "__SPECDOJO_WORKTREE_DIR__";

/** 画面の言語。`locale` を省いた呼び出しは英語のままとする。 */
function screenTranslator(locale: OutputLocale | undefined): DevcontainerTranslator {
  return devcontainerTranslator(locale ?? DEFAULT_SCAFFOLD_LOCALE);
}

async function configuredWorktreeBase(
  repoRoot: string,
  locale: OutputLocale | undefined,
): Promise<string> {
  const configPath = path.join(repoRoot, ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) return devcontainerWorktreeBase(undefined, repoRoot);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(configPath, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const fallback = devcontainerWorktreeBase(undefined, repoRoot);
    const values = { path: configPath, reason, fallback };
    process.stdout.write(`${screenTranslator(locale)("warning.configUnreadable", values)}\n`);
    return fallback;
  }
  return devcontainerWorktreeBase(parsed, repoRoot);
}

/**
 * The `worktree_base` that the Dev Container files are made for, from a parsed
 * `specdojo.config.json`. Without any project it is the value `init` and `config init` write for
 * the first project, so creating the project later does not change the files (PJR-8WGR). A project
 * without the setting uses the default of `exec run`.
 */
export function devcontainerWorktreeBase(parsed: unknown, repoRoot: string): string {
  const config = objectValue(parsed);
  const projects = objectValue(config.projects);
  if (Object.keys(projects).length === 0) return defaultWorktreeBase(repoRoot);
  const current = typeof config.current_project === "string" ? config.current_project : undefined;
  const project = objectValue(current ? projects[current] : undefined);
  const value = objectValue(project.run).worktree_base;
  return typeof value === "string" && value.trim() ? value.trim() : DEFAULT_WORKTREE_BASE;
}

/**
 * Container path of `worktree_base`, or undefined when it cannot be put on a volume: an absolute
 * host path, a path outside the mounted workspace parent, or characters unsafe in a mount entry.
 */
function containerWorktreeDir(
  workspaceRoot: string,
  repoRoot: string,
  worktreeBase: string,
): string | undefined {
  if (path.isAbsolute(worktreeBase)) return undefined;
  const repoDir = path.posix.join(workspaceRoot, path.basename(path.resolve(repoRoot)));
  const target = path.posix.normalize(path.posix.join(repoDir, worktreeBase.replace(/\\/g, "/")));
  const insideWorkspace = target.startsWith(`${workspaceRoot}/`);
  const insideRepo = target === repoDir || target.startsWith(`${repoDir}/`);
  if (!insideWorkspace || insideRepo || !/^[A-Za-z0-9._/-]+$/.test(target)) return undefined;
  return target;
}

/**
 * The exec worktrees (worktree_base, which also holds the sync branch worktrees under .sync/) and
 * node_modules are slow on the shared folder, so they live on named volumes (PJR-37YQ).
 * post-create.sh hands them to the container user and runs npm ci.
 */
function workspaceVolumeMounts(
  workspaceRoot: string,
  worktreeBase: string,
  worktreeDir: string | undefined,
  volumeName: (name: string) => string,
  locale: OutputLocale | undefined,
  warnOutside: boolean,
): string[] {
  if (!worktreeDir && warnOutside) {
    const values = { base: worktreeBase, root: workspaceRoot };
    process.stdout.write(`${screenTranslator(locale)("warning.worktreeOutside", values)}\n`);
  }
  return [
    ...(worktreeDir ? [`source=${volumeName("worktrees")},target=${worktreeDir},type=volume`] : []),
    `source=${volumeName("node-modules")},target=${workspaceRoot}/\${localWorkspaceFolderBasename}/node_modules,type=volume`,
  ];
}

/**
 * Command that makes the worktree directory on the host before the container is created. Otherwise
 * Docker makes the mount point of the volume there as root, and `exec run` on the host cannot write
 * to it (PJR-T7VV). VS Code and `devcontainer up` both run `initializeCommand` on the host, in the
 * repository, with sh or cmd.exe. So it uses only what both shells accept (no `mkdir -p`, no
 * redirect), and lists each parent because mkdir of sh does not make parents. A failure must not
 * keep the container from being created.
 */
function hostWorktreeDirCommand(workspaceRoot: string, worktreeDir: string): string {
  const segments = path.posix.relative(workspaceRoot, worktreeDir).split("/");
  const dirs = segments.map((_, index) => `"../${segments.slice(0, index + 1).join("/")}"`);
  return `cd ${dirs[dirs.length - 1]} || mkdir ${dirs.join(" ")} || exit 0`;
}

export const DEVCONTAINER_PRESETS = ["minimal", "recommended", "full"] as const;
export type DevcontainerPreset = (typeof DEVCONTAINER_PRESETS)[number];

const RECOMMENDED_VSCODE_EXTENSIONS = [
  "mhutchie.git-graph",
  "davidanson.vscode-markdownlint",
  "redhat.vscode-yaml",
  "esbenp.prettier-vscode",
  "unifiedjs.vscode-remark",
  "yzhang.markdown-all-in-one",
  "streetsidesoftware.code-spell-checker",
  "editorconfig.editorconfig",
  "usernamehw.errorlens",
  "tamasfe.even-better-toml",
] as const;

/** The full preset of earlier versions added it. Now the user adds it (see the Kata Guide). */
export const SLIDEV_VSCODE_EXTENSION = "antfu.slidev";

export const PROVIDER_VSCODE_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  claude: ["anthropic.claude-code"],
  codex: ["openai.chatgpt"],
  copilot: ["github.copilot", "github.copilot-chat"],
};

const RECOMMENDED_VSCODE_SETTINGS = {
  "[markdown]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode",
    "editor.formatOnSave": true,
  },
  "[yaml]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode",
    "editor.formatOnSave": true,
  },
  "yaml.schemas": {
    "https://docs.specdojo.org/schemas/v1/agent-members.schema.yaml":
      ".specdojo/agent-members.yaml",
    "https://docs.specdojo.org/schemas/v1/exec-defaults.schema.yaml":
      ".specdojo/exec-defaults.yaml",
    "https://docs.specdojo.org/schemas/v1/job.schema.yaml": "docs/**/jobs/*.yaml",
    "https://docs.specdojo.org/schemas/v1/pm-members.schema.yaml": "docs/**/pm-members.yaml",
    "https://docs.specdojo.org/schemas/v1/pm-review-viewpoints.schema.yaml":
      "docs/**/pm-review-viewpoints.yaml",
    "https://docs.specdojo.org/schemas/v1/pm-roles.schema.yaml": "docs/**/pm-roles.yaml",
    "https://docs.specdojo.org/schemas/v1/routine.schema.yaml": "docs/**/routines/*.yaml",
    "https://docs.specdojo.org/schemas/v1/sch-defaults.schema.yaml": "docs/**/sch-defaults.yaml",
    "https://docs.specdojo.org/schemas/v1/sch-milestones.schema.yaml":
      "docs/**/sch-milestones.yaml",
    "https://docs.specdojo.org/schemas/v1/sch-strategy.schema.yaml": "docs/**/sch-strategy-*.yaml",
    "https://docs.specdojo.org/schemas/v1/sch-track.schema.yaml": "docs/**/sch-track-*.yaml",
  },
} as const;

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function providerExtensions(providers: readonly string[]): string[] {
  return unique(providers.flatMap((provider) => PROVIDER_VSCODE_EXTENSIONS[provider] ?? []));
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** `containerEnv.TZ` を書く。`containerEnv` が無ければ作り、object でなければ何も変えない。 */
function setContainerTimeZone(devcontainer: Record<string, unknown>, timeZone: string): void {
  const containerEnv: unknown = devcontainer.containerEnv ?? {};
  if (typeof containerEnv !== "object" || Array.isArray(containerEnv)) return;
  devcontainer.containerEnv = { ...containerEnv, TZ: timeZone };
}

/** `.vscode/extensions.json` に書く中身。合わせられないファイルは書き換えず、手で足す id だけを持つ。 */
export type ExtensionsFile = { content: string } | { addByHand: string[] };

/**
 * 推奨の拡張を `.vscode/extensions.json` に合わせる。VS Code はこのファイルに注釈と末尾のカンマを許すため、
 * JSON として読めなければ JSONC として読み、足りない id だけを挿し込んで元の書き方を残す。
 */
async function mergeExtensionsFile(
  pathname: string,
  extensions: string[],
): Promise<ExtensionsFile> {
  const original = existsSync(pathname) ? await readFile(pathname, "utf8") : "{}";
  let parsed: unknown;
  let plainJson = true;
  try {
    parsed = JSON.parse(original);
  } catch {
    plainJson = false;
    const errors: ParseError[] = [];
    parsed = parse(original, errors, { allowTrailingComma: true });
    if (errors.length > 0) return { addByHand: extensions };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { addByHand: extensions };
  }
  const file = parsed as Record<string, unknown>;
  const current: unknown = file.recommendations ?? [];
  if (!Array.isArray(current)) return { addByHand: extensions };
  if (plainJson) {
    file.recommendations = unique([
      ...current.filter((value): value is string => typeof value === "string"),
      ...extensions,
    ]);
    return { content: `${JSON.stringify(file, null, 2)}\n` };
  }

  const formattingOptions = {
    insertSpaces: true,
    tabSize: 2,
    eol: original.includes("\r\n") ? "\r\n" : "\n",
  };
  const missing = extensions.filter((extension) => !current.includes(extension));
  if (!Array.isArray(file.recommendations)) {
    const edits = modify(original, ["recommendations"], missing, { formattingOptions });
    return { content: applyEdits(original, edits) };
  }
  let content = original;
  for (const extension of missing) {
    const edits = modify(content, ["recommendations", -1], extension, {
      formattingOptions,
      isArrayInsertion: true,
    });
    content = applyEdits(content, edits);
  }
  return { content };
}

function resolveWorkspaceName(repoRoot: string, override: string | undefined): string {
  const workspaceName = override ?? path.basename(path.dirname(path.resolve(repoRoot)));
  if (workspaceName === "." || workspaceName === ".." || !/^[A-Za-z0-9._-]+$/.test(workspaceName)) {
    throw new Error(
      `Invalid workspace name: ${JSON.stringify(workspaceName)}. Use only ASCII letters, numbers, dot, underscore, and hyphen.`,
    );
  }
  return workspaceName;
}

function repositoryVolumePrefix(repoRoot: string): string {
  const repositoryName = path.basename(path.resolve(repoRoot)).toLowerCase();
  const safeName = repositoryName.replace(/[^a-z0-9_.-]+/g, "-").replace(/^[._-]+|[._-]+$/g, "");
  return safeName || "project";
}

function extractPortNumber(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 && value <= 65535 ? value : undefined;
  }
  // 変数を含む番号は、コンテナを作るまで決まらない。
  if (typeof value === "string" && !value.includes("${")) {
    const trimmed = value.trim();
    const withoutProto = trimmed.replace(/\/(tcp|udp)$/, "");
    const parts = withoutProto.split(":");
    const portStr = parts.length === 3 ? parts[1] : parts[0];
    const parsed = parseInt(portStr, 10);
    return !isNaN(parsed) && parsed > 0 && parsed <= 65535 ? parsed : undefined;
  }
  return undefined;
}

export function extractPublishedPorts(devcontainer: Record<string, unknown>): number[] {
  const ports: number[] = [];

  const addPort = (val: unknown) => {
    const port = extractPortNumber(val);
    if (port !== undefined && !ports.includes(port)) {
      ports.push(port);
    }
  };

  const appPort = devcontainer.appPort;
  if (Array.isArray(appPort)) {
    for (const p of appPort) addPort(p);
  } else if (appPort !== undefined) {
    addPort(appPort);
  }

  const forwardPorts = devcontainer.forwardPorts;
  if (Array.isArray(forwardPorts)) {
    for (const p of forwardPorts) addPort(p);
  } else if (forwardPorts !== undefined) {
    addPort(forwardPorts);
  }

  return ports;
}

/** `docsPortOpen` は、文書サイトのホスト側の番号がコンテナを作るまで決まらないことを表す。 */
export function generateSshConfigSample(
  ports: number[],
  locale?: OutputLocale,
  docsPortOpen = false,
): string {
  const t = devcontainerTranslator(locale);
  const lines: string[] = [
    `# ${t("sshConfig.title")}`,
    `# ${t("sshConfig.placeholders")}`,
    "",
    `# ${t("sshConfig.host")}`,
    "Host <host>",
    "  HostName <host>",
    "  User <user>",
    "",
    `# ${t("sshConfig.tmux")}`,
    `# ${t("sshConfig.path")}`,
    `# ${t("sshConfig.dockerOnly")}`,
    `# ${t("sshConfig.cliStart")}`,
    `# ${t("sshConfig.checkCli")}`,
    `# ${t("sshConfig.cliMissing")}`,
    "Host <host>-tmux",
    "  HostName <host>",
    "  User <user>",
    "  RequestTTY force",
    "  RemoteCommand ~/bin/specdojo-tmux.sh",
  ];

  for (const port of ports) {
    lines.push(`  LocalForward ${port} 127.0.0.1:${port}`);
  }
  if (docsPortOpen) {
    lines.push(`  # ${t("sshConfig.docsPortOpen")}`, `  # ${t("sshConfig.forwardExample")}`);
  } else if (ports.length === 0) {
    lines.push(`  # ${t("sshConfig.addForward")}`, `  # ${t("sshConfig.forwardExample")}`);
  }

  lines.push("");
  return lines.join("\n");
}

export interface DevcontainerFiles {
  devcontainer: Record<string, unknown>;
  postCreateScript: string;
  lifecycleScripts?: Record<string, string>;
  tmuxConfTemplate?: string;
  emacsInitTemplate?: string;
  vimrcTemplate?: string;
  extensionsFile?: ExtensionsFile;
  specdojoTmuxScript: string;
  sshConfigScript: string;
}

export type RenderDevcontainerOptions = Omit<RunDevcontainerScaffoldOptions, "force" | "dryRun"> & {
  /** Do not warn about a worktree_base outside the workspace (for renders that are only compared). */
  suppressWorktreeWarning?: boolean;
  /** Keep the Slidev extension that an earlier full preset or the user added (for comparison). */
  keepSlidevExtension?: boolean;
};

/** 書き込まずに、devcontainer の scaffold が作るファイルの中身を組み立てる。 */
export async function renderDevcontainerFiles(
  opts: RenderDevcontainerOptions,
): Promise<DevcontainerFiles> {
  const {
    packageRoot,
    repoRoot,
    workspaceName: workspaceNameOverride,
    preset,
    providers,
    editors,
    ollama,
    cron,
    tmux,
  } = opts;
  if (preset !== undefined && !DEVCONTAINER_PRESETS.includes(preset as DevcontainerPreset)) {
    throw new Error(
      `Unknown Dev Container preset: ${preset}. Available: ${DEVCONTAINER_PRESETS.join(", ")}`,
    );
  }
  const includesRecommended = preset === "recommended" || preset === "full";
  const full = preset === "full";
  const effectiveEditors = unique([...editors, ...(includesRecommended ? ["emacs", "vim"] : [])]);
  const effectiveTmux = tmux || includesRecommended;
  const effectiveOllama = ollama || full;
  const effectiveCron = cron || full;
  const workspaceName = resolveWorkspaceName(repoRoot, workspaceNameOverride);

  const templateDir = path.join(packageRoot, "templates", "devcontainer");
  if (!existsSync(templateDir)) {
    throw new Error(`Template directory not found: ${templateDir}`);
  }

  // devcontainer.json をパースして改変する
  const devcontainerJsonPath = path.join(templateDir, "devcontainer.json");
  const baseJsonStr = await readFile(devcontainerJsonPath, "utf8");
  const devcontainer = JSON.parse(baseJsonStr);
  const workspaceRoot = `/workspaces/${workspaceName}`;
  devcontainer.workspaceMount = `source=\${localWorkspaceFolder}/..,target=${workspaceRoot},type=bind,consistency=cached`;
  devcontainer.workspaceFolder = `${workspaceRoot}/\${localWorkspaceFolderBasename}`;
  // 実行中のコンテナへのアタッチではコマンドが別のフォルダから実行されるため、置き場を環境変数で渡す。
  if (devcontainer.containerEnv?.SPECDOJO_DEVCONTAINER_DIR !== undefined) {
    devcontainer.containerEnv.SPECDOJO_DEVCONTAINER_DIR = `${devcontainer.workspaceFolder}/.devcontainer`;
  }
  if (opts.timeZone) setContainerTimeZone(devcontainer, opts.timeZone);
  const { hostPort } = opts;
  // 雛形の appPort は番号を決めない形。固定する番号があるときだけ置き換える。
  if (hostPort !== undefined) devcontainer.appPort = [docsAppPort(hostPort)];
  if (hostPort !== undefined && hostPort !== CONTAINER_DOCS_PORT) {
    // portsAttributes のキーはコンテナの中の番号のため、ホスト側の番号は表示名に書く。
    devcontainer.portsAttributes[String(CONTAINER_DOCS_PORT)].label += ` (host port ${hostPort})`;
  }
  const volumePrefix = repositoryVolumePrefix(repoRoot);
  const volumeName = (name: string) => `${volumePrefix}-specdojo-${name}`;
  devcontainer.mounts = devcontainer.mounts.map((mount: string) =>
    mount.replace(/^source=specdojo-/, `source=${volumePrefix}-specdojo-`),
  );
  const worktreeBase = opts.worktreeBase ?? (await configuredWorktreeBase(repoRoot, opts.locale));
  const worktreeDir = containerWorktreeDir(workspaceRoot, repoRoot, worktreeBase);
  devcontainer.mounts.push(
    ...workspaceVolumeMounts(
      workspaceRoot,
      worktreeBase,
      worktreeDir,
      volumeName,
      opts.locale,
      !opts.suppressWorktreeWarning,
    ),
  );

  if (worktreeDir) {
    devcontainer.initializeCommand = hostWorktreeDirCommand(workspaceRoot, worktreeDir);
  }

  const postCreateScriptPath = path.join(templateDir, "post-create.sh");
  let postCreateScript = (await readFile(postCreateScriptPath, "utf8")).replace(
    POST_CREATE_WORKTREE_DIR_PLACEHOLDER,
    worktreeDir ?? "",
  );

  // options に応じて json と script を改変
  const aptPackages: string[] = [];
  const extraScripts: string[] = [];
  let tmuxConfTemplate: string | undefined;
  let emacsInitTemplate: string | undefined;
  let vimrcTemplate: string | undefined;

  if (includesRecommended) {
    aptPackages.push("gh");
    devcontainer.mounts.push(`source=${volumeName("gh")},target=/home/node/.config/gh,type=volume`);
    aptPackages.push("ripgrep", "fd-find", "fzf", "yq", "shellcheck", "shfmt");
    extraScripts.push(`# Debian installs fd as fdfind. Expose the upstream command name as well.
if command -v fdfind >/dev/null 2>&1 && ! command -v fd >/dev/null 2>&1; then
  sudo ln -s "$(command -v fdfind)" /usr/local/bin/fd
fi`);
  }

  if (effectiveTmux) {
    aptPackages.push("tmux");
    tmuxConfTemplate = await readFile(path.join(templateDir, "tmux.conf"), "utf8");
    extraScripts.push(`# Link bundled tmux.conf when tmux is enabled, preserving any non-symlink user configuration.
SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
if [ -f "\${SCRIPT_DIR}/tmux.conf" ]; then
  if [ ! -e "$HOME/.tmux.conf" ] || [ -L "$HOME/.tmux.conf" ]; then
    ln -sfn "\${SCRIPT_DIR}/tmux.conf" "$HOME/.tmux.conf"
  fi
fi`);
  }
  if (effectiveCron) {
    aptPackages.push("cron");
    devcontainer.postAttachCommand =
      'bash "$SPECDOJO_DEVCONTAINER_DIR/ensure-cron.sh" && bash "$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh"';
  }

  const knownEditors = new Set(["emacs", "vim"]);
  for (const editor of effectiveEditors) {
    if (!knownEditors.has(editor)) {
      process.stdout.write(
        `${screenTranslator(opts.locale)("warning.unknownEditor", { name: editor })}\n`,
      );
    }

    if (editor === "emacs") {
      aptPackages.push("emacs-nox", "ripgrep");
      emacsInitTemplate = await readFile(path.join(templateDir, "emacs", "init.el"), "utf8");
      extraScripts.push(`sudo npm install --global \\
  typescript@6.0.3 \\
  typescript-language-server@6.0.1 \\
  yaml-language-server@1.24.0 \\
  bash-language-server@5.8.1

MARKSMAN_VERSION="2026-02-08"
case "$(dpkg --print-architecture)" in
  amd64)
    MARKSMAN_ARCH="x64"
    MARKSMAN_SHA256="be5098e8213219269c47fc0d916a66fa31ce0602ec967475c722260aabf26087"
    ;;
  arm64)
    MARKSMAN_ARCH="arm64"
    MARKSMAN_SHA256="db8e124527f7f8048e3e6c91821b9c52ef173d92c01e47d221bf1337afd962fb"
    ;;
  *)
    echo "Unsupported architecture for Marksman: $(dpkg --print-architecture)" >&2
    exit 1
    ;;
esac
curl -fsSL --retry 3 \\
  "https://github.com/artempyanykh/marksman/releases/download/$MARKSMAN_VERSION/marksman-linux-$MARKSMAN_ARCH" \\
  -o /tmp/marksman
echo "$MARKSMAN_SHA256  /tmp/marksman" | sha256sum -c -
sudo install -m 0755 /tmp/marksman /usr/local/bin/marksman
rm -f /tmp/marksman

# Keep dotfiles authoritative: install the bundled defaults only when no supported init file exists.
if [ ! -f "$HOME/.emacs" ] && \\
   [ ! -f "$HOME/.emacs.el" ] && \\
   [ ! -f "$HOME/.emacs.d/init.el" ] && \\
   [ ! -f "$HOME/.config/emacs/init.el" ]; then
  if [ -d "$HOME/.emacs.d" ]; then
    EMACS_INIT="$HOME/.emacs.d/init.el"
  else
    EMACS_INIT="$HOME/.config/emacs/init.el"
  fi
  mkdir -p "$(dirname "$EMACS_INIT")"
  SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
  cp "\${SCRIPT_DIR}/emacs/init.el" "$EMACS_INIT"
  echo "Installed Emacs init: $EMACS_INIT"
fi`);
    } else if (editor === "vim") {
      aptPackages.push("vim-nox");
      vimrcTemplate = await readFile(path.join(templateDir, "vim", "vimrc"), "utf8");
      extraScripts.push(`# Keep dotfiles authoritative: install the bundled defaults only when Vim has no user config.
if [ ! -f "$HOME/.vimrc" ] && [ ! -f "$HOME/.vim/vimrc" ]; then
  SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
  cp "\${SCRIPT_DIR}/vim/vimrc" "$HOME/.vimrc"
  echo "Installed Vim config: $HOME/.vimrc"
fi`);
    }
  }

  let vscodeExtensions: string[] = [];
  let extensionsFile: ExtensionsFile | undefined;
  if (includesRecommended) {
    vscodeExtensions = unique([...RECOMMENDED_VSCODE_EXTENSIONS, ...providerExtensions(providers)]);
    const customizations = (devcontainer.customizations ??= {});
    const vscode = (customizations.vscode ??= {});
    const existingExtensions = Array.isArray(vscode.extensions)
      ? vscode.extensions.filter((value: unknown): value is string => typeof value === "string")
      : [];
    vscode.extensions = unique([...existingExtensions, ...vscodeExtensions]);
    const existingSettings = objectValue(vscode.settings);
    vscode.settings = {
      ...existingSettings,
      "[markdown]": {
        ...objectValue(existingSettings["[markdown]"]),
        ...RECOMMENDED_VSCODE_SETTINGS["[markdown]"],
      },
      "[yaml]": {
        ...objectValue(existingSettings["[yaml]"]),
        ...RECOMMENDED_VSCODE_SETTINGS["[yaml]"],
      },
      "yaml.schemas": {
        ...objectValue(existingSettings["yaml.schemas"]),
        ...RECOMMENDED_VSCODE_SETTINGS["yaml.schemas"],
      },
    };

    const extensionsPath = path.join(repoRoot, ".vscode", "extensions.json");
    extensionsFile = await mergeExtensionsFile(extensionsPath, unique(vscodeExtensions));
  }
  if (opts.keepSlidevExtension) {
    const { vscode } = devcontainer.customizations;
    vscode.extensions = unique([...vscode.extensions, SLIDEV_VSCODE_EXTENSION]);
  }

  if (aptPackages.length > 0) {
    devcontainer.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"] = {
      packages: unique(aptPackages).join(","),
      upgradePackages: false,
    };
  }

  if (effectiveOllama) {
    devcontainer.containerEnv["OLLAMA_BASE_URL"] = "http://host.docker.internal:11434";
    devcontainer.containerEnv["LOCAL_OPENAI_BASE_URL"] = "http://host.docker.internal:11434/v1";
  }

  // providers の処理
  const knownProviders = new Set(["claude", "codex", "opencode", "copilot", "antigravity"]);
  for (const provider of providers) {
    if (!knownProviders.has(provider)) {
      process.stdout.write(
        `${screenTranslator(opts.locale)("warning.unknownProvider", { name: provider })}\n`,
      );
    }

    if (provider === "claude") {
      devcontainer.mounts.push(
        `source=${volumeName("claude")},target=/home/node/.claude,type=volume`,
      );
      devcontainer.containerEnv["CLAUDE_CONFIG_DIR"] = "/home/node/.claude";
      extraScripts.push(
        'if ! curl -fsSL https://claude.ai/install.sh | bash; then\n  echo "Warning: Claude Code installer failed."\nfi',
      );
    } else if (provider === "codex") {
      devcontainer.runArgs = devcontainer.runArgs ?? [];
      if (!devcontainer.runArgs.includes("--security-opt=seccomp=unconfined")) {
        devcontainer.runArgs.push("--security-opt=seccomp=unconfined");
      }
      devcontainer.mounts.push(
        `source=${volumeName("codex")},target=/home/node/.codex,type=volume`,
      );
      extraScripts.push(
        "if dpkg-query -W -f='${Status}' bubblewrap 2>/dev/null | grep -qx 'install ok installed'; then\n  if ! sudo apt-get remove -y bubblewrap; then\n    echo \"Warning: Failed to remove system bubblewrap; Codex sandbox may not start.\" >&2\n  fi\nfi",
      );
      // 本リポジトリの devcontainer と同じく公式の install.sh を使い、失敗したら npm で入れる。
      extraScripts.push(
        'if ! curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh; then\n  echo "Warning: Codex installer failed; falling back to npm."\n  sudo npm install -g @openai/codex@latest\nfi',
      );
    } else if (provider === "antigravity") {
      devcontainer.mounts.push(
        `source=${volumeName("antigravity")},target=/home/node/.config/antigravity,type=volume`,
        `source=${volumeName("gemini")},target=/home/node/.gemini,type=volume`,
      );
      extraScripts.push(
        'if ! curl -fsSL https://antigravity.google/cli/install.sh | bash; then\n  echo "Warning: Antigravity CLI installer failed."\nfi',
      );
    } else if (provider === "opencode") {
      devcontainer.mounts.push(
        `source=${volumeName("opencode")},target=/home/node/.config/opencode,type=volume`,
        `source=${volumeName("opencode-data")},target=/home/node/.local/share/opencode,type=volume`,
      );
      devcontainer.containerEnv["OPENCODE_DISABLE_AUTO_UPDATE"] = "1";
      // 本リポジトリで設定を確かめている opencode の npm パッケージ（opencode-ai）を使う。
      extraScripts.push("sudo npm install -g opencode-ai@latest");
    } else if (provider === "copilot") {
      devcontainer.mounts.push(
        `source=${volumeName("copilot")},target=/home/node/.copilot,type=volume`,
      );
      // キーチェーンの無いコンテナでは、サインインの情報もここに保存される。
      devcontainer.containerEnv["COPILOT_HOME"] = "/home/node/.copilot";
      extraScripts.push(
        'if ! sudo npm install -g @github/copilot@latest; then\n  echo "Warning: Copilot CLI installer failed. Install it later with: sudo npm install -g @github/copilot"\nfi',
      );
    }
  }

  if (extraScripts.length > 0) {
    // Insert before the workspace volume and dependency step, which needs the tools above.
    const anchor = postCreateScript.includes(POST_CREATE_DEPENDENCY_ANCHOR)
      ? POST_CREATE_DEPENDENCY_ANCHOR
      : "npm install";
    postCreateScript = postCreateScript.replace(
      anchor,
      extraScripts.join("\n\n") + "\n\n" + anchor,
    );
  }

  const specdojoTmuxTemplatePath = path.join(templateDir, "remote-host", "specdojo-tmux.sh.sample");
  const specdojoTmuxScript = await readFile(specdojoTmuxTemplatePath, "utf8");
  const remoteUser =
    typeof devcontainer.remoteUser === "string" && devcontainer.remoteUser.trim()
      ? devcontainer.remoteUser.trim()
      : "node";
  const userLocalBin = `/home/${remoteUser}/.local/bin`;
  const existingRemoteEnv = objectValue(devcontainer.remoteEnv);
  const existingPath =
    typeof existingRemoteEnv.PATH === "string" ? existingRemoteEnv.PATH : undefined;
  let remotePath: string;
  if (existingPath) {
    if (existingPath === "/home/node/.local/bin:${containerEnv:PATH}") {
      remotePath = `${userLocalBin}:\${containerEnv:PATH}`;
    } else {
      const parts = existingPath.split(":");
      remotePath = parts.includes(userLocalBin) ? existingPath : `${userLocalBin}:${existingPath}`;
    }
  } else {
    remotePath = `${userLocalBin}:\${containerEnv:PATH}`;
  }
  devcontainer.remoteEnv = {
    ...existingRemoteEnv,
    PATH: remotePath,
  };

  const lifecycleScripts: Record<string, string> = {};
  for (const name of [
    "prepare-agent-dirs.sh",
    "post-start.sh",
    "kill-stale-vscode.sh",
    "install-d2.sh",
    ...(effectiveCron ? ["ensure-cron.sh"] : []),
  ]) {
    lifecycleScripts[name] = await readFile(path.join(templateDir, name), "utf8");
  }
  const agentDirs = devcontainer.mounts
    .map((mount: string) => /target=(\/home\/node\/[^,]+)/.exec(mount)?.[1])
    .filter((dir: string | undefined): dir is string => dir !== undefined)
    .map((dir: string) => `  "${dir.replace("/home/node", "${HOME}")}"`)
    .join("\n");
  lifecycleScripts["prepare-agent-dirs.sh"] = lifecycleScripts["prepare-agent-dirs.sh"].replace(
    "__SPECDOJO_AGENT_DIRS__",
    agentDirs,
  );

  const publishedPorts = extractPublishedPorts(devcontainer);
  const sshConfigScript = generateSshConfigSample(
    publishedPorts,
    opts.locale,
    [devcontainer.appPort].flat().includes(OPEN_DOCS_APP_PORT),
  );

  return {
    devcontainer,
    postCreateScript,
    lifecycleScripts,
    tmuxConfTemplate,
    emacsInitTemplate,
    vimrcTemplate,
    extensionsFile,
    specdojoTmuxScript,
    sshConfigScript,
  };
}

/** ホスト側の番号の決まり方の文。 */
function hostPortReport(decision: HostPortDecision, locale: OutputLocale | undefined): string {
  const t = screenTranslator(locale);
  if (decision.reason === "open") return t("hostPort.open");
  const port = String(decision.port);
  if (decision.reason === "existing") {
    return t("hostPort.existing", { port, entry: OPEN_DOCS_APP_PORT });
  }
  return t(decision.inUse ? "hostPort.specifiedInUse" : "hostPort.specified", { port });
}

export async function runDevcontainerScaffold(opts: RunDevcontainerScaffoldOptions): Promise<void> {
  const { repoRoot, force, dryRun } = opts;
  const devcontainerDir = path.join(repoRoot, ".devcontainer");
  const t = sharedTranslator(opts.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  const report = (
    key: "scaffold.written" | "scaffold.wouldWrite" | "scaffold.skipped" | "scaffold.wouldSkip",
    relPath: string,
  ): boolean => process.stdout.write(`${t(key, { path: relPath })}\n`);
  if (existsSync(devcontainerDir) && !force) {
    report(dryRun ? "scaffold.wouldSkip" : "scaffold.skipped", ".devcontainer/");
    await reportProvidersMissingFromContainer(repoRoot, opts.providers, opts.locale);
    return;
  }
  const timeZoneDecision =
    opts.timeZone === undefined ? devcontainerTimeZone(readConfigUnvalidated(repoRoot)) : undefined;
  const timeZone = timeZoneDecision ? decidedTimeZone(timeZoneDecision) : opts.timeZone;
  const reportTimeZone = (): void => {
    if (!timeZoneDecision) return;
    const locale = opts.locale ?? DEFAULT_SCAFFOLD_LOCALE;
    process.stdout.write(
      formatTimeZoneReport({ decision: timeZoneDecision, devcontainer: "created", locale }),
    );
  };
  const hostPort = await chooseHostPort(repoRoot, opts.hostPort, opts.hostPortEnvironment);
  const reportHostPort = (): boolean =>
    process.stdout.write(`${hostPortReport(hostPort, opts.locale)}\n`);
  const {
    postCreateScript,
    lifecycleScripts,
    devcontainer,
    tmuxConfTemplate,
    emacsInitTemplate,
    vimrcTemplate,
    extensionsFile,
    specdojoTmuxScript,
    sshConfigScript,
  } = await renderDevcontainerFiles({ ...opts, timeZone, hostPort: hostPort.port });
  if (extensionsFile && "addByHand" in extensionsFile) {
    const warning = screenTranslator(opts.locale)("warning.extensionsUnmergeable", {
      path: ".vscode/extensions.json",
      extensions: extensionsFile.addByHand.map((extension) => `\n  - ${extension}`).join(""),
    });
    process.stdout.write(`${warning}\n`);
  }
  const extensionsContent =
    extensionsFile && "content" in extensionsFile ? extensionsFile.content : undefined;
  const mainFiles = [
    ".devcontainer/devcontainer.json",
    ".devcontainer/post-create.sh",
    ...(tmuxConfTemplate !== undefined ? [".devcontainer/tmux.conf"] : []),
    ...(emacsInitTemplate !== undefined ? [".devcontainer/emacs/init.el"] : []),
    ...(vimrcTemplate !== undefined ? [".devcontainer/vim/vimrc"] : []),
    ...(extensionsContent !== undefined ? [".vscode/extensions.json"] : []),
    ".devcontainer/remote-host/specdojo-tmux.sh.sample",
    ".devcontainer/remote-host/ssh-config.sample",
  ];

  if (dryRun) {
    for (const name of Object.keys(lifecycleScripts ?? {}))
      report("scaffold.wouldWrite", `.devcontainer/${name}`);
    for (const relPath of mainFiles) report("scaffold.wouldWrite", relPath);
    reportHostPort();
    reportTimeZone();
    return;
  }

  await mkdir(devcontainerDir, { recursive: true });
  await writeFile(
    path.join(devcontainerDir, "devcontainer.json"),
    JSON.stringify(devcontainer, null, 2) + "\n",
    "utf8",
  );
  await writeFile(path.join(devcontainerDir, "post-create.sh"), postCreateScript, "utf8");
  for (const [name, content] of Object.entries(lifecycleScripts ?? {})) {
    await writeFile(path.join(devcontainerDir, name), content, "utf8");
    report("scaffold.written", `.devcontainer/${name}`);
  }
  if (tmuxConfTemplate !== undefined) {
    await writeFile(path.join(devcontainerDir, "tmux.conf"), tmuxConfTemplate, "utf8");
  }
  if (emacsInitTemplate !== undefined) {
    await mkdir(path.join(devcontainerDir, "emacs"), { recursive: true });
    await writeFile(path.join(devcontainerDir, "emacs", "init.el"), emacsInitTemplate, "utf8");
  }
  if (vimrcTemplate !== undefined) {
    await mkdir(path.join(devcontainerDir, "vim"), { recursive: true });
    await writeFile(path.join(devcontainerDir, "vim", "vimrc"), vimrcTemplate, "utf8");
  }
  if (extensionsContent !== undefined) {
    await mkdir(path.join(repoRoot, ".vscode"), { recursive: true });
    await writeFile(path.join(repoRoot, ".vscode", "extensions.json"), extensionsContent, "utf8");
  }
  const remoteHostDir = path.join(devcontainerDir, "remote-host");
  await mkdir(remoteHostDir, { recursive: true });
  await writeFile(path.join(remoteHostDir, "specdojo-tmux.sh.sample"), specdojoTmuxScript, "utf8");
  await writeFile(path.join(remoteHostDir, "ssh-config.sample"), sshConfigScript, "utf8");

  for (const relPath of mainFiles) report("scaffold.written", relPath);

  // update が手を加えたかを見分けられるよう、配った中身を記録する（PJR-YZEV）。
  // `.vscode/extensions.json` は利用者の内容と混ぜて書くため記録しない。
  const distributed: Array<[string, string | undefined]> = [
    [".devcontainer/devcontainer.json", JSON.stringify(devcontainer, null, 2) + "\n"],
    [".devcontainer/post-create.sh", postCreateScript],
    ...Object.entries(lifecycleScripts ?? {}).map(([name, content]): [string, string] => [
      `.devcontainer/${name}`,
      content,
    ]),
    [".devcontainer/tmux.conf", tmuxConfTemplate],
    [".devcontainer/emacs/init.el", emacsInitTemplate],
    [".devcontainer/vim/vimrc", vimrcTemplate],
    [".devcontainer/remote-host/specdojo-tmux.sh.sample", specdojoTmuxScript],
    [".devcontainer/remote-host/ssh-config.sample", sshConfigScript],
  ];
  const recorded = await recordMatchingDistributedFiles(
    repoRoot,
    distributed
      .filter((item): item is [string, string] => item[1] !== undefined)
      .map(([relPath, content]) => ({ relPath, content })),
    packageVersionAt(opts.packageRoot),
  );
  if (recorded)
    process.stdout.write(`${t("scaffold.recorded", { path: DISTRIBUTED_FILES_PATH })}\n`);

  reportHostPort();
  reportTimeZone();
  process.stdout.write(`${screenTranslator(opts.locale)("nextSteps")}\n`);
}

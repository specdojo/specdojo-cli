import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parse, printParseErrorCode, type ParseError } from "jsonc-parser";
import {
  COORDINATOR_MARKER_PATHS,
  coordinatorBasePath,
  coordinatorProvidersInUse,
  declaredCoordinators,
  renderCoordinatorFiles,
} from "../coordinator/scaffold-files.js";
import {
  devcontainerWorktreeBase,
  PROVIDER_VSCODE_EXTENSIONS,
  renderDevcontainerFiles,
  SLIDEV_VSCODE_EXTENSION,
  type DevcontainerFiles,
  type RenderDevcontainerOptions,
} from "../devcontainer/scaffold.js";
import { publishedDocsHostPort } from "../devcontainer/host-port.js";
import { PROVIDER_MOUNT_TARGETS } from "../shared/container-providers.js";
import { renderGithubActionsWorkflow } from "../shared/github-actions-scaffold.js";
import {
  HOST_SCRIPT_TEMPLATES,
  hostScriptTemplatePath,
  type HostScriptPath,
} from "../shared/host-scripts.js";
import { LEFTHOOK_TOOL_FILES, renderLefthookConfig } from "../shared/lefthook-scaffold.js";
import {
  getOutputLocale,
  loadConfig,
  readConfigUnvalidated,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { retainedReview, type DistributedFiles } from "../shared/distributed-files.js";
import { classifyCopy, type DriftCandidate } from "./scaffold-drift.js";

// init と config scaffold が設定から組み立てて配る lefthook.yml・workflow・devcontainer を、
// 新しい版の描画結果と比べる。原本のファイルは無く、利用リポジトリの設定から生成する。
// provider の設定ではない `.specdojo/host/` の tmux のスクリプト（host）と、統括の project に合わせて
// 描画する統括の skill・権限設定（coordinator）も、ここで原本と比べる。

export const GENERATED_GROUPS = [
  "lefthook",
  "github-actions",
  "devcontainer",
  "host",
  "coordinator",
] as const;
export type GeneratedGroup = (typeof GENERATED_GROUPS)[number];

const HOST_SCRIPT_PATHS = Object.keys(HOST_SCRIPT_TEMPLATES) as HostScriptPath[];

/** 比べられなかった配布物と、その理由。 */
export interface SkippedGenerated {
  group: GeneratedGroup;
  path: string;
  reason: string;
}

export interface GeneratedDriftResult {
  candidates: DriftCandidate[];
  skipped: SkippedGenerated[];
}

type RenderedFiles = Map<string, string>;

interface Renderers {
  lefthook(config: SpecDojoConfig, options: { protectMain?: boolean }): string;
  workflow(config: SpecDojoConfig): string;
  devcontainer(options: RenderDevcontainerOptions): Promise<DevcontainerFiles>;
  coordinator: typeof renderCoordinatorFiles;
}

const IN_PROCESS_RENDERERS: Renderers = {
  lefthook: renderLefthookConfig,
  workflow: renderGithubActionsWorkflow,
  devcontainer: renderDevcontainerFiles,
  coordinator: renderCoordinatorFiles,
};

const LEFTHOOK_PATH = "lefthook.yml";
const WORKFLOW_PATH = ".github/workflows/specdojo-checks.yml";
const DEVCONTAINER_JSON_PATH = ".devcontainer/devcontainer.json";
/** `config scaffold --github-actions` が workflow と一緒に配る、`tools/` のファイル。 */
const WORKFLOW_TOOL_FILES = ["specdojo-evidence-scan.mjs"] as const;
const isWorkflowTool = (relPath: string): boolean =>
  WORKFLOW_TOOL_FILES.some((filename) => relPath === `tools/${filename}`);
/** 作業フォルダに依らない描画に使う、実在しない固定の置き場と名前。 */
const STABLE_WORKSPACE_NAME = "specdojo-stable-workspace";
const STABLE_REPO_ROOT = path.resolve("/", STABLE_WORKSPACE_NAME, "specdojo-stable-repository");

async function importFunction(root: string, relDist: string, name: string): Promise<unknown> {
  const file = path.join(root, "dist", ...relDist.split("/"));
  if (!existsSync(file)) return undefined;
  const loaded: unknown = await import(pathToFileURL(file).href);
  if (typeof loaded !== "object" || loaded === null) return undefined;
  const value = (loaded as Record<string, unknown>)[name];
  return typeof value === "function" ? value : undefined;
}

/**
 * パッケージの dist から描画の関数を読む。dist が無い、またはその版に関数が無いときは、
 * 動いている版の関数を使う（配る原本のテンプレートはパッケージのものを読む）。
 */
async function loadRenderers(packageRoot: string): Promise<Renderers> {
  const lefthook = await importFunction(
    packageRoot,
    "shared/lefthook-scaffold.js",
    "renderLefthookConfig",
  );
  const workflow = await importFunction(
    packageRoot,
    "shared/github-actions-scaffold.js",
    "renderGithubActionsWorkflow",
  );
  const devcontainer = await importFunction(
    packageRoot,
    "devcontainer/scaffold.js",
    "renderDevcontainerFiles",
  );
  const coordinator = await importFunction(
    packageRoot,
    "coordinator/scaffold-files.js",
    "renderCoordinatorFiles",
  );
  return {
    lefthook: (lefthook as Renderers["lefthook"] | undefined) ?? IN_PROCESS_RENDERERS.lefthook,
    workflow: (workflow as Renderers["workflow"] | undefined) ?? IN_PROCESS_RENDERERS.workflow,
    devcontainer:
      (devcontainer as Renderers["devcontainer"] | undefined) ?? IN_PROCESS_RENDERERS.devcontainer,
    coordinator:
      (coordinator as Renderers["coordinator"] | undefined) ?? IN_PROCESS_RENDERERS.coordinator,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** mount から provider を見分け、選んだ順に返す。scaffold は選んだ順に mount を足す。 */
function mountedProviders(mounts: readonly string[]): string[] {
  return Object.entries(PROVIDER_MOUNT_TARGETS)
    .map(([name, target]) => ({
      name,
      index: mounts.findIndex((mount) => mount.includes(`target=${target},`)),
    }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index)
    .map(({ name }) => name);
}

/**
 * 前の版の copilot の写しには専用の mount が無いため、VS Code の拡張でも見分け、CLI と mount を足す
 * 差分を出せるようにする。scaffold は 2 つを一緒に足すので、両方あるときだけ選んだとみなし、片方だけを
 * 手で足した写しの判定は変えない。拡張の並びは選んだ順なので、選んだ順に並ぶほかの provider の間の、
 * 同じ位置に入れる。
 */
function withCopilot(providers: readonly string[], extensions: readonly unknown[]): string[] {
  const ordered = [...providers];
  if (ordered.includes("copilot")) return ordered;
  const copilot = PROVIDER_VSCODE_EXTENSIONS.copilot;
  if (!copilot.every((id) => extensions.includes(id))) return ordered;
  const position = extensions.indexOf(copilot[0]);
  const next = ordered.findIndex((provider) =>
    PROVIDER_VSCODE_EXTENSIONS[provider]?.some((id) => extensions.indexOf(id) > position),
  );
  ordered.splice(next < 0 ? ordered.length : next, 0, "copilot");
  return ordered;
}

type InferredDevcontainerOptions = Omit<RenderDevcontainerOptions, "packageRoot">;

/** 既存の devcontainer.json などから、scaffold の条件（preset・provider など）を推し量る。 */
async function inferDevcontainerOptions(repoRoot: string): Promise<InferredDevcontainerOptions> {
  const content = await readFile(path.join(repoRoot, ...DEVCONTAINER_JSON_PATH.split("/")), "utf8");
  const errors: ParseError[] = [];
  const parsed: unknown = parse(content, errors, { allowTrailingComma: true });
  if (errors.length > 0) {
    const error = errors[0];
    const before = content.slice(0, error.offset).split(/\r\n|\r|\n/u);
    throw new Error(
      `JSONC ${printParseErrorCode(error.error)} at line ${before.length}, column ${before[before.length - 1].length + 1}; compare .devcontainer/devcontainer.json manually with the installed package template templates/devcontainer/devcontainer.json, accounting for scaffold options`,
    );
  }
  if (!isRecord(parsed)) throw new Error("devcontainer.json is not an object");
  const mounts = Array.isArray(parsed.mounts)
    ? parsed.mounts.filter((mount): mount is string => typeof mount === "string")
    : [];
  const hasMount = (target: string) => mounts.some((mount) => mount.includes(`target=${target},`));
  const workspaceMount = typeof parsed.workspaceMount === "string" ? parsed.workspaceMount : "";
  const workspaceName = /target=\/workspaces\/([^,]+),/u.exec(workspaceMount)?.[1];
  const features = isRecord(parsed.features) ? parsed.features : {};
  const apt = features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"];
  const aptPackages =
    isRecord(apt) && typeof apt.packages === "string" ? apt.packages.split(",") : [];
  const containerEnv = isRecord(parsed.containerEnv) ? parsed.containerEnv : {};
  const devcontainerDir = path.join(repoRoot, ".devcontainer");
  const ollama = typeof containerEnv.OLLAMA_BASE_URL === "string";
  // 接続時に cron を確かめる処理が無い版の写しもあるため、package の一覧も見る。
  const cron =
    aptPackages.includes("cron") ||
    (typeof parsed.postAttachCommand === "string" && parsed.postAttachCommand.includes("cron"));
  const customizations = isRecord(parsed.customizations) ? parsed.customizations : {};
  const vscode = isRecord(customizations.vscode) ? customizations.vscode : {};
  const extensions: unknown[] = Array.isArray(vscode.extensions) ? vscode.extensions : [];
  // 前の版の full か利用者が足した Slidev の拡張。preset の判定には使わず、外す差分も出さない。
  const keepSlidevExtension = extensions.includes(SLIDEV_VSCODE_EXTENSION);
  // full は recommended に Ollama と cron を足した構成。片方だけの recommended とは区別する。
  const preset = !hasMount("/home/node/.config/gh")
    ? undefined
    : ollama && cron
      ? "full"
      : "recommended";
  return {
    repoRoot,
    workspaceName,
    preset,
    providers: withCopilot(mountedProviders(mounts), extensions),
    editors: [
      existsSync(path.join(devcontainerDir, "emacs")) ? "emacs" : "",
      existsSync(path.join(devcontainerDir, "vim")) ? "vim" : "",
    ].filter((name) => name !== ""),
    ollama,
    cron,
    tmux: existsSync(path.join(devcontainerDir, "tmux.conf")),
    // 時間帯は利用者が決める値のため、書いてあればそのまま残し、無ければ足す差分を出さない。
    timeZone: typeof containerEnv.TZ === "string" ? containerEnv.TZ : null,
    keepSlidevExtension,
    // 固定したホスト側の番号は利用者が決めた値のため、今の番号で描画する。
    hostPort: publishedDocsHostPort(parsed),
  };
}

function devcontainerFileMap(files: DevcontainerFiles): RenderedFiles {
  const map: RenderedFiles = new Map([
    [DEVCONTAINER_JSON_PATH, `${JSON.stringify(files.devcontainer, null, 2)}\n`],
    [".devcontainer/post-create.sh", files.postCreateScript],
    ...Object.entries(files.lifecycleScripts ?? {}).map(([name, content]): [string, string] => [
      `.devcontainer/${name}`,
      content,
    ]),
    [".devcontainer/remote-host/specdojo-tmux.sh.sample", files.specdojoTmuxScript],
    [".devcontainer/remote-host/ssh-config.sample", files.sshConfigScript],
  ]);
  if (files.tmuxConfTemplate !== undefined) {
    map.set(".devcontainer/tmux.conf", files.tmuxConfTemplate);
  }
  if (files.emacsInitTemplate !== undefined) {
    map.set(".devcontainer/emacs/init.el", files.emacsInitTemplate);
  }
  if (files.vimrcTemplate !== undefined) {
    map.set(".devcontainer/vim/vimrc", files.vimrcTemplate);
  }
  return map;
}

interface RenderContext {
  repoRoot: string;
  config: SpecDojoConfig | null;
}

async function renderGroup(
  group: GeneratedGroup,
  renderers: Renderers,
  packageRoot: string,
  context: RenderContext,
): Promise<RenderedFiles> {
  if (group === "devcontainer") {
    const options = await inferDevcontainerOptions(context.repoRoot);
    // `devcontainer scaffold` と同じ読み方で言語を選び、見本の言語の違いを差分にしない。
    const locale = getOutputLocale(readConfigUnvalidated(context.repoRoot));
    return devcontainerFileMap(await renderers.devcontainer({ ...options, packageRoot, locale }));
  }
  if (group === "host") {
    // 使っているスクリプトだけを比べる。使っていない方を、足りないファイルとして勧めない。
    const files: RenderedFiles = new Map();
    for (const relPath of HOST_SCRIPT_PATHS) {
      const source = hostScriptTemplatePath(packageRoot, relPath);
      if (existsSync(source) && existsSync(path.join(context.repoRoot, ...relPath.split("/")))) {
        files.set(relPath, await readFile(source, "utf8"));
      }
    }
    return files;
  }
  if (!context.config) {
    throw new Error("`.specdojo/specdojo.config.json` is missing; the file is generated from it");
  }
  if (group === "coordinator") {
    const coordinators = declaredCoordinators(context.config);
    // 統括をやめた後に残ったファイルは比べない。
    if (coordinators.length === 0) return new Map();
    if (coordinators.length > 1) {
      throw new Error(
        `more than one project declares coordinator (${coordinators.join(", ")}); the files are generated for one`,
      );
    }
    const projectId = coordinators[0];
    const basePath = coordinatorBasePath(context.config.projects[projectId].base_path ?? "");
    if (basePath === undefined) {
      throw new Error(`base_path of ${projectId} cannot be written in the permission settings`);
    }
    return renderers.coordinator({
      packageRoot,
      target: { projectId, basePath },
      providers: coordinatorProvidersInUse((relPath) =>
        existsSync(path.join(context.repoRoot, ...relPath.split("/"))),
      ),
    });
  }
  // hook と workflow の入口のファイルは、パッケージの templates/lefthook/tools をそのまま配る。
  const addTools = async (files: RenderedFiles, filenames: readonly string[]) => {
    for (const filename of filenames) {
      const source = path.join(packageRoot, "templates", "lefthook", "tools", filename);
      if (existsSync(source)) files.set(`tools/${filename}`, await readFile(source, "utf8"));
    }
    return files;
  };
  if (group === "github-actions") {
    // workflow が呼ぶ検査のスクリプトは、hook を使わない環境でも比べる（PJR-TNS0）。
    return addTools(
      new Map([[WORKFLOW_PATH, renderers.workflow(context.config)]]),
      WORKFLOW_TOOL_FILES,
    );
  }
  const current = await readFile(path.join(context.repoRoot, LEFTHOOK_PATH), "utf8");
  const protectMain = current.includes("--protect-main");
  return addTools(
    new Map([[LEFTHOOK_PATH, renderers.lefthook(context.config, { protectMain })]]),
    LEFTHOOK_TOOL_FILES,
  );
}

/**
 * 「残す」判断のハッシュに使う描画（PJR-B8M4）。devcontainer は作業フォルダとその親の名前を中身に
 * 入れるため、固定の名前で描画し直す。描画した後の文字の置き換えは、フォルダの名前が雛形のほかの
 * 語と重なると雛形の部分まで変えるため使わない。ほかのグループはフォルダに依らないため undefined。
 */
async function renderStableGroup(
  group: GeneratedGroup,
  renderers: Renderers,
  packageRoot: string,
  repoRoot: string,
): Promise<RenderedFiles | undefined> {
  if (group !== "devcontainer") return undefined;
  const options = await inferDevcontainerOptions(repoRoot);
  return renderStableDevcontainer(options, renderers, packageRoot, repoRoot);
}

async function renderStableDevcontainer(
  options: InferredDevcontainerOptions,
  renderers: Renderers,
  packageRoot: string,
  repoRoot: string,
): Promise<RenderedFiles> {
  const config = readConfigUnvalidated(repoRoot);
  return devcontainerFileMap(
    await renderers.devcontainer({
      ...options,
      packageRoot,
      repoRoot: STABLE_REPO_ROOT,
      workspaceName: STABLE_WORKSPACE_NAME,
      worktreeBase: devcontainerWorktreeBase(config, STABLE_REPO_ROOT),
      locale: getOutputLocale(config),
      suppressWorktreeWarning: true,
      // TZ を手で足した写しを、前の版で「残す」とした判断も有効なままにする。
      timeZone: null,
    }),
  );
}

/**
 * 前の版は、選んだ順に依らず PROVIDER_MOUNT_TARGETS の順で描画して比べていた。その描画に合わせて
 * 更新した写しと「残す」と記録した写しに新しい注意を出さないよう、同じ順の描画も用意する。
 * 選んだ順と同じになるとき、または前の版も選んだ順で描画していた copilot を含むときは undefined。
 */
async function renderFixedOrderGroup(
  group: GeneratedGroup,
  renderers: Renderers,
  packageRoot: string,
  repoRoot: string,
): Promise<{ next: RenderedFiles; stable: RenderedFiles } | undefined> {
  if (group !== "devcontainer") return undefined;
  const selected = await inferDevcontainerOptions(repoRoot);
  if (selected.providers.includes("copilot")) return undefined;
  const providers = Object.keys(PROVIDER_MOUNT_TARGETS).filter((name) =>
    selected.providers.includes(name),
  );
  if (providers.every((name, index) => name === selected.providers[index])) return undefined;
  const options = { ...selected, providers };
  const locale = getOutputLocale(readConfigUnvalidated(repoRoot));
  const next = await renderers.devcontainer({
    ...options,
    packageRoot,
    locale,
    suppressWorktreeWarning: true,
  });
  return {
    next: devcontainerFileMap(next),
    stable: await renderStableDevcontainer(options, renderers, packageRoot, repoRoot),
  };
}

/** グループの目印のファイル。どれかがあれば、その配布物を使っているとみなす。 */
const GROUP_MARKER_PATHS: Readonly<Record<GeneratedGroup, readonly string[]>> = {
  lefthook: [LEFTHOOK_PATH],
  "github-actions": [WORKFLOW_PATH],
  devcontainer: [DEVCONTAINER_JSON_PATH],
  host: HOST_SCRIPT_PATHS,
  coordinator: COORDINATOR_MARKER_PATHS,
};

/**
 * 手で写した統括のファイルは、書き換えて使う前提だったため比べない。`config scaffold --coordinator` が
 * 置いて記録したもの（または「残す」と記録したもの）があるときだけ、統括の配布物を使っているとみなす。
 */
function isGroupMarker(
  group: GeneratedGroup,
  relPath: string,
  record: DistributedFiles | undefined,
): boolean {
  if (group !== "coordinator") return true;
  return record?.files[relPath] !== undefined || record?.retained?.[relPath] !== undefined;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 設定から生成して配るファイルのうち、利用リポジトリが使っているものを新しい版の描画と比べる。
 * previousRoot は今の版。渡すと、今の版の描画と比べて手で直したかを分け、今の版にもあったのに
 * 無いファイルは利用者が消したものとみなして候補にしない。record（配った写しの記録）があれば、
 * 由来はそれを正とする。版を上げた後の確かめのように previousRoot が無くても、同じ組の記録が
 * あれば、記録に無いファイルを新しく配るファイルとして候補にする（PJR-Q4K0）。distributed を渡すと、比べたファイルの新しい版の中身を入れる。
 */
export async function collectGeneratedDriftCandidates(opts: {
  repoRoot: string;
  nextRoot: string;
  previousRoot?: string;
  record?: DistributedFiles;
  distributed?: Map<string, string>;
}): Promise<GeneratedDriftResult> {
  const candidates: DriftCandidate[] = [];
  const skipped: SkippedGenerated[] = [];
  let config: SpecDojoConfig | null = null;
  let configError: string | undefined;
  try {
    config = loadConfig(opts.repoRoot).config;
  } catch (error) {
    configError = errorText(error);
  }
  const context: RenderContext = { repoRoot: opts.repoRoot, config };
  // hook と workflow の両方が配るファイルは、先のグループで 1 度だけ比べる。
  const compared = new Set<string>();

  for (const group of GENERATED_GROUPS) {
    const marker = GROUP_MARKER_PATHS[group].find(
      (relPath) =>
        existsSync(path.join(opts.repoRoot, ...relPath.split("/"))) &&
        isGroupMarker(group, relPath, opts.record),
    );
    if (marker === undefined) continue;
    let next: RenderedFiles;
    let stable: RenderedFiles | undefined;
    let fixedOrder: Awaited<ReturnType<typeof renderFixedOrderGroup>>;
    try {
      const renderers = await loadRenderers(opts.nextRoot);
      next = await renderGroup(group, renderers, opts.nextRoot, context);
      stable = await renderStableGroup(group, renderers, opts.nextRoot, opts.repoRoot);
      fixedOrder = await renderFixedOrderGroup(group, renderers, opts.nextRoot, opts.repoRoot);
    } catch (error) {
      skipped.push({
        group,
        path: marker,
        reason: group === "devcontainer" ? errorText(error) : (configError ?? errorText(error)),
      });
      continue;
    }
    let previous: RenderedFiles | undefined;
    if (opts.previousRoot) {
      try {
        previous = await renderGroup(
          group,
          await loadRenderers(opts.previousRoot),
          opts.previousRoot,
          context,
        );
      } catch {
        previous = undefined;
      }
    }
    // hook と workflow の両方が配るファイルの記録は、自作の lefthook.yml でも残るため数えない。
    const groupRecorded = [...next.keys()].some(
      (relPath) =>
        opts.record?.files[relPath] && !(group === "lefthook" && isWorkflowTool(relPath)),
    );
    for (const [relPath, nextContent] of [...next].sort(([a], [b]) => a.localeCompare(b))) {
      if (compared.has(relPath)) continue;
      compared.add(relPath);
      const destinationPath = path.join(opts.repoRoot, ...relPath.split("/"));
      const entry = { sourcePath: "", destinationPath, destinationRelPath: relPath };
      opts.distributed?.set(relPath, nextContent);
      const retainedCurrent = existsSync(destinationPath)
        ? await readFile(destinationPath, "utf8")
        : undefined;
      const fixedContent = fixedOrder?.next.get(relPath);
      if (fixedContent !== undefined) {
        const fixedStable = fixedOrder?.stable.get(relPath);
        const review = retainedReview(
          opts.record,
          relPath,
          retainedCurrent,
          fixedContent,
          fixedStable,
        );
        if (review === "") continue;
        if (review === undefined && retainedCurrent === fixedContent) {
          // 終わりに配った写しとして記録できるよう、手元と同じ順の中身を渡す。
          opts.distributed?.set(relPath, fixedContent);
          continue;
        }
      }
      const stableContent = stable?.get(relPath);
      const reviewReason = retainedReview(
        opts.record,
        relPath,
        retainedCurrent,
        nextContent,
        stableContent,
      );
      if (reviewReason === "") continue;
      if (reviewReason) {
        candidates.push({
          provider: group,
          kind: retainedCurrent === undefined ? "missing" : "changed",
          origin: "modified",
          entry,
          currentContent: retainedCurrent,
          nextContent,
          stableContent,
          reviewReason,
        });
        continue;
      }
      if (retainedCurrent === undefined) {
        // 今の版の描画か配った記録にあるのに無いファイルは、利用者が消したものとして扱う。
        if (previous?.has(relPath) || opts.record?.files[relPath]) continue;
        candidates.push({
          provider: group,
          kind: "missing",
          // 同じ組の記録も無ければ、消したものと見分けられない。聞かずに足さず、無いことだけを示す。
          origin: previous || groupRecorded ? "new-file" : "unknown",
          entry,
          currentContent: undefined,
          nextContent,
          stableContent,
        });
        continue;
      }
      const currentContent = retainedCurrent;
      if (currentContent === nextContent) continue;
      candidates.push({
        provider: group,
        kind: "changed",
        origin: classifyCopy(relPath, previous?.get(relPath), currentContent, opts.record),
        entry,
        currentContent,
        nextContent,
        stableContent,
      });
    }
  }
  return { candidates, skipped };
}

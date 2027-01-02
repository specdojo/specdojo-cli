// `specdojo config scaffold --coordinator`: 統括の宣言・skill・権限設定・運用メモ・起動 script を置く。
//
// 書く前に、宣言・provider・`base_path`・package.json をすべて確かめ、誤りがあれば何も書かない。
// commit と push はしない。
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { applyEdits, modify } from "jsonc-parser";
import { comparableRealPath } from "../shared/comparable-path.js";
import { validateCoordinatorDeclarations } from "../shared/coordinator-config.js";
import {
  DISTRIBUTED_FILES_PATH,
  packageVersionAt,
  recordMatchingDistributedFiles,
} from "../shared/distributed-files.js";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import { sharedTranslator } from "../shared/messages/index.js";
import {
  addOrchestratorNpmScripts,
  readPackageJsonScripts,
  specdojoPackageRootDir,
} from "../shared/provider-scaffold.js";
import {
  getOutputLocale,
  getProjectPlaybookPath,
  loadConfig,
  readConfigUnvalidated,
  resolveExternalProjectRoot,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { unifiedDiff } from "../update/scaffold-drift.js";
import { resolveManagedProjects } from "./collect.js";
import { coordinatorTranslator, type CoordinatorTranslator } from "./messages/index.js";
import {
  COORDINATOR_PROVIDERS,
  coordinatorBasePath,
  coordinatorLaunchScript,
  declaredCoordinators,
  fillCoordinatorTemplate,
  isCoordinatorProvider,
  renderCoordinatorFiles,
  type CoordinatorProvider,
  type CoordinatorTarget,
} from "./scaffold-files.js";

const CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";
const PLAYBOOK_TEMPLATES: Readonly<Record<OutputLocale, string>> = {
  ja: "pm-coordinator-playbook-template.md",
  en: "pm-coordinator-playbook-template.en.md",
};

export type CoordinatorScaffoldOptions = {
  /** 統括の project。省くと、設定に 1 つだけある統括を使う。 */
  project?: string;
  provider?: string;
  /** 管理する project。設定にある宣言へ足す。 */
  manages?: readonly string[];
  force?: boolean;
  dryRun?: boolean;
};

export type CoordinatorScaffoldPlan = {
  configPath: string;
  config: SpecDojoConfig;
  original: string;
  /** 宣言を書いた後の設定の内容。変わらなければ `original` と同じ。 */
  content: string;
  provider: CoordinatorProvider;
  target: CoordinatorTarget;
};

/** 相手の側の宣言を、相手の設定に足す形で示す。 */
function counterpartSnippet(
  rootDir: string,
  externalRoot: string,
  coordinatorId: string,
  projectId: string,
): string {
  const path = relative(
    repositoryIdentityRoot(externalRoot),
    repositoryIdentityRoot(rootDir),
  ).replaceAll("\\", "/");
  return JSON.stringify(
    {
      external_projects: { coordinator: { path: path || ".", project_id: coordinatorId } },
      projects: { [projectId]: { coordinated_by: { project: "coordinator" } } },
    },
    null,
    2,
  );
}

function sameRepository(left: string, right: string): boolean {
  const real = (root: string): string => {
    const identity = repositoryIdentityRoot(root);
    try {
      return comparableRealPath(identity);
    } catch {
      return identity;
    }
  };
  return real(left) === real(right);
}

/**
 * 別のリポジトリの project が、この統括を指しているか。相手の設定は書かないため、指していなければ
 * 片方だけの宣言になる前に止める。
 */
function externalProblem(
  rootDir: string,
  config: SpecDojoConfig,
  coordinatorId: string,
  alias: string,
  t: CoordinatorTranslator,
): string | undefined {
  const external = config.external_projects?.[alias];
  if (!external) return undefined;
  const root = resolveExternalProjectRoot(rootDir, external);
  const other = readConfigUnvalidated(root);
  if (!other) return t("scaffold.externalUnreadable", { alias, path: external.path });
  const declared = other.projects[external.project_id]?.coordinated_by?.project;
  if (declared !== undefined) {
    if (declared === coordinatorId && sameRepository(root, rootDir)) return undefined;
    const back = other.external_projects?.[declared];
    if (
      back?.project_id === coordinatorId &&
      sameRepository(resolveExternalProjectRoot(root, back), rootDir)
    ) {
      return undefined;
    }
  }
  return t("scaffold.externalUndeclared", {
    alias,
    path: external.path,
    snippet: counterpartSnippet(rootDir, root, coordinatorId, external.project_id),
  });
}

function selectCoordinator(
  config: SpecDojoConfig,
  requested: string | undefined,
  t: CoordinatorTranslator,
): string {
  const declared = declaredCoordinators(config);
  const projectId = requested?.trim() || (declared.length === 1 ? declared[0] : undefined);
  if (!projectId) throw new Error(t("scaffold.projectRequired"));
  if (!config.projects[projectId]) {
    throw new Error(t("scaffold.unknownProject", { project: projectId }));
  }
  const other = declared.find((id) => id !== projectId);
  if (other) throw new Error(t("scaffold.otherCoordinator", { project: projectId, other }));
  return projectId;
}

/** 書く内容を決める。誤りがあれば、何も書く前に投げる。 */
export function planCoordinatorScaffold(
  rootDir: string,
  options: CoordinatorScaffoldOptions,
): CoordinatorScaffoldPlan {
  const { configPath, config: effective } = loadConfig(rootDir);
  if (!effective) {
    throw new Error(coordinatorTranslator("en")("scaffold.configMissing", { path: configPath }));
  }
  // 手元の設定の差し替えを共有の設定へ書かないよう、書き換える元には共有の設定だけを読む。
  const original = readFileSync(configPath, "utf8");
  const shared = JSON.parse(original) as SpecDojoConfig;
  const t = coordinatorTranslator(getOutputLocale(shared));

  const supported = COORDINATOR_PROVIDERS.join(", ");
  const provider = options.provider?.trim();
  if (!provider) throw new Error(t("scaffold.providerRequired", { supported }));
  if (!isCoordinatorProvider(provider)) {
    throw new Error(t("scaffold.providerUnsupported", { provider, supported }));
  }

  const projectId = selectCoordinator(shared, options.project, t);
  const project = shared.projects[projectId]!;
  const basePath = coordinatorBasePath(String(project.base_path ?? ""));
  if (basePath === undefined || !/^[\w.-]+$/u.test(projectId) || projectId.startsWith("-")) {
    throw new Error(
      t("scaffold.basePath", { project: projectId, path: String(project.base_path ?? "") }),
    );
  }

  // 片方だけの宣言を残さないよう、すでにこの統括を指している project も管理に入れる。
  const pointing = Object.keys(shared.projects).filter(
    (id) => id !== projectId && shared.projects[id]?.coordinated_by?.project === projectId,
  );
  const manages = [
    ...new Set([
      ...(project.coordinator?.manages ?? []),
      ...(options.manages ?? []).map((value) => value.trim()),
      ...pointing,
    ]),
  ];
  if (manages.length === 0) throw new Error(t("scaffold.managesRequired"));

  const next = structuredClone(shared);
  next.projects[projectId]!.coordinator = { ...project.coordinator, manages };
  const problems: string[] = [];
  const managedHere = manages.filter((id) => id !== projectId && Object.hasOwn(next.projects, id));
  for (const id of managedHere) {
    const current = next.projects[id]!.coordinated_by?.project;
    if (current !== undefined && current !== projectId) {
      problems.push(t("scaffold.managedByOther", { project: id, other: current }));
      continue;
    }
    next.projects[id]!.coordinated_by = { project: projectId };
  }
  const scope = {
    projectIds: Object.keys(next.projects),
    externalAliases: Object.keys(effective.external_projects ?? {}),
  };
  for (const [id, entry] of Object.entries(next.projects)) {
    problems.push(...validateCoordinatorDeclarations(id, entry, scope));
  }
  const external = manages.filter((id) => !Object.hasOwn(next.projects, id));
  for (const alias of external) {
    const problem = externalProblem(rootDir, effective, projectId, alias, t);
    if (problem) problems.push(problem);
  }
  if (problems.length > 0) {
    throw new Error([t("scaffold.invalid"), ...problems.map((line) => `  - ${line}`)].join("\n"));
  }
  if (external.length > 0) {
    // 2 つの値が同じ project を指す宣言は `coordinator collect` が拒む。書く前に同じ検査を通す。
    resolveManagedProjects(
      rootDir,
      { ...next, external_projects: effective.external_projects },
      projectId,
    );
  }

  const formattingOptions = {
    insertSpaces: true,
    tabSize: 2,
    eol: original.includes("\r\n") ? "\r\n" : "\n",
  };
  let content = original;
  const set = (path: string[], value: unknown): void => {
    content = applyEdits(content, modify(content, path, value, { formattingOptions }));
  };
  if (JSON.stringify(project.coordinator?.manages) !== JSON.stringify(manages)) {
    set(["projects", projectId, "coordinator", "manages"], manages);
  }
  for (const id of managedHere) {
    if (shared.projects[id]!.coordinated_by === undefined) {
      set(["projects", id, "coordinated_by"], { project: projectId });
    }
  }
  return { configPath, config: next, original, content, provider, target: { projectId, basePath } };
}

const DOCS_SITE_PACKAGE = "@specdojo/docs-site";
const DOCS_SITE_SCRIPT = { name: "docs:dev", command: "specdojo-docs-site dev ." } as const;

/** 文書サイトの package を使えるか。package.json の宣言か、`node_modules` の実物で見分ける。 */
function hasDocsSitePackage(rootDir: string, packageJson: Record<string, unknown>): boolean {
  const isDeclared = ["dependencies", "devDependencies", "optionalDependencies"].some((key) => {
    const entries = packageJson[key];
    return typeof entries === "object" && entries !== null && DOCS_SITE_PACKAGE in entries;
  });
  return isDeclared || existsSync(join(rootDir, "node_modules", DOCS_SITE_PACKAGE, "package.json"));
}

type FileAction = "write" | "same" | "keep";

function fileAction(rootDir: string, relPath: string, content: string, force: boolean): FileAction {
  const path = join(rootDir, ...relPath.split("/"));
  if (!existsSync(path)) return "write";
  if (!force) return "keep";
  return readFileSync(path, "utf8") === content ? "same" : "write";
}

async function writeText(rootDir: string, relPath: string, content: string): Promise<void> {
  const path = join(rootDir, ...relPath.split("/"));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, "utf8");
}

export async function runCoordinatorScaffold(
  options: CoordinatorScaffoldOptions,
  roots: { rootDir?: string; packageRoot?: string } = {},
): Promise<void> {
  const rootDir = roots.rootDir ?? specdojoRootDir();
  const packageRoot = roots.packageRoot ?? specdojoPackageRootDir();
  const plan = planCoordinatorScaffold(rootDir, options);
  const { config, provider, target } = plan;
  const dryRun = !!options.dryRun;
  const locale = getOutputLocale(config);
  const t = coordinatorTranslator(locale);
  const shared = sharedTranslator(locale);
  const out = (line: string): void => {
    process.stdout.write(`${line}\n`);
  };

  const packageJsonPath = join(rootDir, "package.json");
  // package.json が無いときは undefined。起動 script を足せないことは、足すときに示す。
  let hasDocsSite: boolean | undefined;
  if (existsSync(packageJsonPath)) {
    try {
      const { parsed } = readPackageJsonScripts(readFileSync(packageJsonPath, "utf8"));
      hasDocsSite = hasDocsSitePackage(rootDir, parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(shared("scaffold.packageFailed", { path: packageJsonPath, error: message }), {
        cause: error,
      });
    }
  }
  const files = await renderCoordinatorFiles({ packageRoot, target, providers: [provider] });
  const project = config.projects[target.projectId]!;
  const playbookPath = getProjectPlaybookPath(project).replaceAll("\\", "/");
  const playbook = fillCoordinatorTemplate(
    await readFile(
      join(packageRoot, "templates", "coordinator", PLAYBOOK_TEMPLATES[locale]),
      "utf8",
    ),
    { _PROJECT_ID_: target.projectId, _PROJECT_NAME_: project.name?.trim() || target.projectId },
  );

  // 運用メモは利用者が育てる文書のため、`--force` でも上書きせず、配った写しとしても記録しない。
  const planned = [
    ...[...files].map(([relPath, content]) => ({ relPath, content, force: !!options.force })),
    { relPath: playbookPath, content: playbook, force: false },
  ];
  for (const { relPath, content, force } of planned) {
    const write = fileAction(rootDir, relPath, content, force) === "write";
    if (write && !dryRun) await writeText(rootDir, relPath, content);
    const key = write ? (dryRun ? "scaffold.wouldWrite" : "scaffold.written") : "scaffold.skipped";
    out(shared(key, { path: relPath }));
  }

  const script = coordinatorLaunchScript(provider, target);
  await addOrchestratorNpmScripts(
    packageJsonPath,
    {
      [script.name]: script.command,
      // 入っていない package の script は動かないため足さない。今ある `docs:dev` は上書きしない。
      ...(hasDocsSite ? { [DOCS_SITE_SCRIPT.name]: DOCS_SITE_SCRIPT.command } : {}),
    },
    { dryRun, t: shared },
  );
  if (hasDocsSite === false) {
    out(t("scaffold.docsSiteMissing", { script: DOCS_SITE_SCRIPT.name, name: DOCS_SITE_PACKAGE }));
  }

  // 2 つの向きの宣言は 1 度の書き込みでそろえる。ファイルの後に書き、途中で止まっても片方を残さない。
  if (plan.content === plan.original) {
    out(t("scaffold.configUnchanged", { path: CONFIG_RELATIVE_PATH }));
  } else if (dryRun) {
    out(shared("scaffold.wouldUpdate", { path: CONFIG_RELATIVE_PATH }));
    process.stdout.write(
      unifiedDiff(plan.original, plan.content, {
        before: CONFIG_RELATIVE_PATH,
        after: CONFIG_RELATIVE_PATH,
      }),
    );
  } else {
    await writeFile(plan.configPath, plan.content, "utf8");
    out(shared("scaffold.updated", { path: CONFIG_RELATIVE_PATH }));
  }
  if (dryRun) return;

  const recorded = await recordMatchingDistributedFiles(
    rootDir,
    [...files].map(([relPath, content]) => ({ relPath, content })),
    packageVersionAt(packageRoot),
  );
  if (recorded) out(shared("scaffold.recorded", { path: DISTRIBUTED_FILES_PATH }));

  const steps = [
    t("scaffold.nextShared", { base: target.basePath }),
    t("scaffold.nextProject", { base: target.basePath, project: target.projectId }),
    t("scaffold.nextCollect", { project: target.projectId }),
    t(provider === "codex" ? "scaffold.nextLaunchCodex" : "scaffold.nextLaunch", {
      script: script.name,
    }),
    ...(hasDocsSite ? [t("scaffold.nextDocs", { script: DOCS_SITE_SCRIPT.name })] : []),
  ];
  out(t("scaffold.next"));
  steps.forEach((step, index) => out(`  ${index + 1}. ${step}`));
}

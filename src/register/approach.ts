import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { collectResolvedDeliverables, loadCatalogDocs } from "../catalog/build.js";
import { resolveBasePath } from "../catalog/paths.js";
import { collectDocIndexEntries } from "../docs/doc-index.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { isYamlDocument, parseYamlMetadata } from "../shared/document-metadata.js";
import { isBundledPackagePath } from "../shared/package-paths.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import {
  getProjectCatalogPath,
  loadConfig,
  specdojoRootDir,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import { APPROACHES, type Approach } from "../shared/agent-types.js";
import { load } from "../shared/yaml.js";
import { assertAuthorableKataId, authoredKataExists, authoringKind } from "../kata/authoring.js";
import { CATALOG_LESS_APPROACHES, resolveRegisterDeliverableTarget } from "./deliverable-target.js";
import {
  isDocumentSetApproach,
  MIN_DOCUMENT_SET_TARGETS,
  resolveDocumentSetTargets,
} from "./document-set-target.js";
import { resolveAuthoringSources } from "./authoring-sources.js";
import { isPlanningApproach, validatePlanningTarget } from "./planning.js";

const MAINTENANCE_TARGET_KIND: Partial<Record<Approach, string>> = {
  "rulebook-maintenance": "rulebook",
  "recipe-maintenance": "recipe",
  "sample-maintenance": "sample",
  "template-maintenance": "template",
};

function resolvedIndexPath(repoRoot: string, projectId: string, indexedPath: string): string {
  const withoutLine = indexedPath.replace(/:\d+$/, "");
  if (isRepoQualifiedPath(withoutLine)) {
    return resolveCatalogFilePath(
      repoResolverContextForProject(repoRoot, projectId || undefined),
      withoutLine,
    );
  }
  return resolve(isAbsolute(withoutLine) ? withoutLine : resolve(repoRoot, withoutLine));
}

function catalogDeliverableDocIds(
  catalogPath: string,
  repoRoot: string,
  projectId: string,
): Set<string> {
  const ids = new Set<string>();
  if (!existsSync(catalogPath)) return ids;

  for (const loaded of loadCatalogDocs(catalogPath)) {
    const deliverables: Parameters<typeof collectResolvedDeliverables>[2] = [];
    collectResolvedDeliverables(
      loaded.doc.groups,
      resolveBasePath("", loaded.doc.base_path),
      deliverables,
    );
    for (const deliverable of deliverables) {
      // register の対象指定では、PJR-H72A が定める成果物 local_id の canonical 形式も
      // 受け付ける。文書が既にあれば、その frontmatter の実 ID も同じ成果物として扱う。
      ids.add(`${projectId}:${deliverable.item.local_id}`);
      let path: string | undefined;
      try {
        path = isRepoQualifiedPath(deliverable.resolvedPath)
          ? resolveCatalogFilePath(
              repoResolverContextForProject(repoRoot, projectId || undefined),
              deliverable.resolvedPath,
            )
          : resolve(repoRoot, deliverable.resolvedPath);
      } catch {
        path = undefined;
      }
      if (path && existsSync(path)) {
        try {
          const content = readFileSync(path, "utf8");
          const id = isYamlDocument(path)
            ? parseYamlMetadata(content)?.id
            : readSpecdojoNamespace(content).id;
          if (typeof id === "string" && id.trim()) {
            ids.add(id.trim());
            continue;
          }
        } catch {
          // 読み取り不能・不正 frontmatter は配置規約による ID へフォールバックする。
        }
      }

      const normalizedPath = deliverable.resolvedPath.replaceAll("\\", "/").replace(/^\/+/, "");
      if (/^docs\/[a-z]{2}\/product(?:\/|$)/.test(normalizedPath)) {
        ids.add(deliverable.item.local_id);
      }
    }
  }
  return ids;
}

function targetDocumentType(path: string): string | undefined {
  if (!existsSync(path)) return undefined;
  const content = readFileSync(path, "utf8");
  if (path.endsWith(".md")) {
    const type = readSpecdojoNamespace(content).type;
    return typeof type === "string" ? type : undefined;
  }
  const parsed = load(content);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const type = (parsed as Record<string, unknown>).type;
  return typeof type === "string" ? type : undefined;
}

export type RegisterApproachValidationOptions = {
  repoRoot: string;
  projectId: string;
  catalogPath?: string;
  approach?: string;
  targets?: readonly string[];
  sources?: readonly string[];
  targetPath?: string;
  targetRulebook?: string;
  project?: SpecDojoProjectConfig;
  validateTargetsWithoutApproach?: boolean;
};

// register の個票に approach を書く時点で、対象が一意かつ実行方式に合うことを保証する。
// kata は都度 docs から収集した索引、成果物は DCT を正本として解決し、生成済みの
// .specdojo/doc-index.json の鮮度や成果物文書の作成済み・未作成には依存しない。
export function validateRegisterApproachTargets(opts: RegisterApproachValidationOptions): void {
  const approachText = opts.approach?.trim();
  const targets = [...new Set((opts.targets ?? []).map((target) => target.trim()).filter(Boolean))];
  const sources = [...new Set((opts.sources ?? []).map((source) => source.trim()).filter(Boolean))];
  let approach: Approach | undefined;

  if (approachText !== undefined) {
    if (!(APPROACHES as readonly string[]).includes(approachText)) {
      throw new Error(
        `Invalid approach: "${approachText}". Must be one of: ${APPROACHES.join(", ")}`,
      );
    }
    approach = approachText as Approach;
    const kind = authoringKind(approach);
    if (isDocumentSetApproach(approach)) {
      if (targets.length < MIN_DOCUMENT_SET_TARGETS) {
        throw new Error(
          `Approach "${approach}" requires at least ${MIN_DOCUMENT_SET_TARGETS} --target documents (received ${targets.length})`,
        );
      }
    } else if (!kind && targets.length !== 1) {
      throw new Error(
        `Approach "${approach}" requires exactly one --target doc id (received ${targets.length})`,
      );
    }
    if (kind && targets.length < 1) {
      throw new Error(`Approach "${approach}" requires the new kata id as the first --target`);
    }
  }

  if (
    (opts.targetPath !== undefined || opts.targetRulebook !== undefined) &&
    (!approach || !CATALOG_LESS_APPROACHES.includes(approach))
  ) {
    throw new Error("--target-path and --target-rulebook require a supported deliverable approach");
  }

  if (sources.length > 0 && !authoringKind(approach)) {
    throw new Error("--source is only valid with a *-authoring approach");
  }

  if (!approach && !opts.validateTargetsWithoutApproach) return;
  if (targets.length === 0) return;

  if (isPlanningApproach(approach)) {
    validatePlanningTarget({
      repoRoot: opts.repoRoot,
      approach,
      target: targets[0],
      project:
        opts.project ??
        loadConfig(opts.repoRoot).config?.projects[opts.projectId] ??
        (opts.catalogPath ? { catalog_path: opts.catalogPath } : {}),
    });
    return;
  }

  if (approach && isDocumentSetApproach(approach)) {
    resolveDocumentSetTargets({
      repoRoot: opts.repoRoot,
      projectId: opts.projectId,
      ...(opts.catalogPath ? { catalogPath: opts.catalogPath } : {}),
      approach,
      targets,
    });
    return;
  }

  const entries = collectDocIndexEntries(resolve(opts.repoRoot, "docs"), opts.repoRoot, undefined, {
    resourceRoots: { repositoryRoot: opts.repoRoot, projectId: opts.projectId },
  });
  if (!approach) {
    for (const target of targets) {
      if (!entries[target]) {
        throw new Error(`Target document id is not resolvable via the document index: ${target}`);
      }
    }
    return;
  }

  const authoringTargetKind = authoringKind(approach);
  if (authoringTargetKind) {
    const [kataId, ...legacySources] = targets;
    if (!kataId) {
      throw new Error(`Approach "${approach}" requires the new kata id as the first --target`);
    }
    assertAuthorableKataId(kataId, authoringTargetKind, opts.repoRoot, opts.projectId);
    if (entries[kataId] || authoredKataExists(kataId, opts.repoRoot, opts.projectId)) {
      throw new Error(
        `Kata id ${kataId} already exists; use ${authoringTargetKind}-maintenance instead`,
      );
    }
    const sourceRefs = [...new Set([...legacySources, ...sources])];
    if (sourceRefs.length === 0) return;
    const project =
      opts.project ?? loadConfig(opts.repoRoot).config?.projects[opts.projectId] ?? {};
    resolveAuthoringSources({ repoRoot: opts.repoRoot, project, sources: sourceRefs });
    return;
  }

  const expectedKind = MAINTENANCE_TARGET_KIND[approach];
  const [targetId] = targets;
  if (expectedKind) {
    const indexedPath = entries[targetId];
    if (!indexedPath) {
      throw new Error(`Target document id is not resolvable via the document index: ${targetId}`);
    }
    const withoutLine = indexedPath.replace(/:\d+$/, "");
    if (
      !isRepoQualifiedPath(withoutLine) &&
      (withoutLine.replaceAll("\\", "/").startsWith("node_modules/") ||
        isBundledPackagePath(opts.repoRoot, withoutLine))
    ) {
      throw new Error(
        `Approach "${approach}" cannot edit bundled package kata ${targetId} (${withoutLine}); eject it with "specdojo kata eject --id ${targetId}" or declare the SpecDojo repository in projects.<id>.repos`,
      );
    }
    // sample は見本にする成果物の type を持つため、種類は ID の命名で判定する。
    if (expectedKind === "sample") {
      if (!targetId.endsWith("-sample")) {
        throw new Error(
          `Approach "${approach}" requires a sample document target with an id ending in -sample: ${targetId}`,
        );
      }
      return;
    }
    const actualKind = targetDocumentType(
      resolvedIndexPath(opts.repoRoot, opts.projectId, indexedPath),
    );
    if (actualKind !== expectedKind) {
      throw new Error(
        `Approach "${approach}" requires a ${expectedKind} document target, but ${targetId} has type "${actualKind ?? "unknown"}"`,
      );
    }
    return;
  }

  if (CATALOG_LESS_APPROACHES.includes(approach)) {
    if (
      opts.catalogPath &&
      !catalogDeliverableDocIds(opts.catalogPath, opts.repoRoot, opts.projectId).has(targetId) &&
      !(opts.targetPath && opts.targetRulebook)
    ) {
      throw new Error(
        `Approach "${approach}" requires a deliverable document from the project catalog, but ${targetId} is not a catalog deliverable`,
      );
    }
    resolveRegisterDeliverableTarget({ ...opts, approach, targetId });
    return;
  }

  if (!opts.catalogPath) {
    throw new Error(
      `Approach "${approach}" requires a deliverable target, but catalog_path is not configured for project ${opts.projectId}`,
    );
  }
  const deliverableDocIds = catalogDeliverableDocIds(
    opts.catalogPath,
    opts.repoRoot,
    opts.projectId,
  );
  if (!deliverableDocIds.has(targetId)) {
    throw new Error(
      `Approach "${approach}" requires a deliverable document from the project catalog, but ${targetId} is not a catalog deliverable`,
    );
  }
}

/** 調べるだけの項目は変更の対象を持たない。対象を宣言する approach・targets との併用を拒否する。 */
export function assertReadOnlyWithoutTargets(item: {
  approach?: string;
  targets?: readonly string[];
}): void {
  const declared = [
    item.approach ? "approach" : undefined,
    item.targets && item.targets.length > 0 ? "targets" : undefined,
  ].filter((name): name is string => name !== undefined);
  if (declared.length === 0) return;
  throw new Error(
    `A read-only item cannot have ${declared.join(" and ")}, which declare what the run edits. ` +
      "Remove them (--approach - / --target -), or drop the read-only declaration (--no-read-only).",
  );
}

export function validateRegisterApproachTargetsForProject(opts: {
  projectId: string;
  approach?: string;
  targets?: readonly string[];
  sources?: readonly string[];
  targetPath?: string;
  targetRulebook?: string;
  validateTargetsWithoutApproach?: boolean;
}): void {
  const repoRoot = specdojoRootDir();
  const { config, configPath } = loadConfig();
  const project = config?.projects[opts.projectId];
  if (!project) {
    throw new Error(`Unknown project: ${opts.projectId} (check ${configPath})`);
  }
  const catalogPath = getProjectCatalogPath(project);
  validateRegisterApproachTargets({
    repoRoot,
    projectId: opts.projectId,
    ...(catalogPath ? { catalogPath: resolve(repoRoot, catalogPath) } : {}),
    ...(opts.approach !== undefined ? { approach: opts.approach } : {}),
    ...(opts.targets !== undefined ? { targets: opts.targets } : {}),
    ...(opts.sources !== undefined ? { sources: opts.sources } : {}),
    project,
    ...(opts.targetPath !== undefined ? { targetPath: opts.targetPath } : {}),
    ...(opts.targetRulebook !== undefined ? { targetRulebook: opts.targetRulebook } : {}),
    ...(opts.validateTargetsWithoutApproach !== undefined
      ? { validateTargetsWithoutApproach: opts.validateTargetsWithoutApproach }
      : {}),
  });
}

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { dump, load } from "./yaml.js";
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import { resolveSpecdojoPath } from "./template-resolution.js";
import {
  getOutputLocale,
  getProjectViewpointsPath,
  loadConfig,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "./specdojo-config.js";

export const COMMON_VIEWPOINTS_ID = "specdojo:pm-review-viewpoints";

export function commonViewpointsPath(): string {
  return resolveSpecdojoPath("docs/ja/specdojo/defaults/pm-review-viewpoints.yaml");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function buildViewpointsOverlay(
  commonPath: string,
  projectId: string,
  locale?: OutputLocale,
): Record<string, unknown> {
  const common = load(readFileSync(commonPath, "utf8"));
  if (!isRecord(common)) {
    throw new Error(`Review viewpoints file is not a YAML mapping: ${commonPath}`);
  }
  if (common["id"] !== COMMON_VIEWPOINTS_ID) {
    throw new Error(`Common review viewpoints id must be '${COMMON_VIEWPOINTS_ID}': ${commonPath}`);
  }
  return {
    id: `${projectId}:pm-review-viewpoints`,
    type: "project",
    status: "draft",
    title: sharedTranslator(locale)("viewpoints.title"),
    rulebook: "none",
    version: 1,
    project_id: projectId,
    extends: COMMON_VIEWPOINTS_ID,
    viewpoints: [],
    role_viewpoint_sets: [],
    disabled: { viewpoints: [], role_viewpoint_sets: [] },
  };
}

export function scaffoldViewpoints(opts: {
  commonPath: string;
  projectId: string;
  outputPath: string;
  force: boolean;
  locale?: OutputLocale;
}): { written: boolean; skipped: boolean } {
  const { commonPath, projectId, outputPath, force, locale } = opts;

  if (existsSync(outputPath) && !force) return { written: false, skipped: true };

  const doc = buildViewpointsOverlay(commonPath, projectId, locale);
  // dirname also splits Windows paths, which use `\` as the separator.
  const dir = dirname(outputPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  writeFileSync(outputPath, dump(doc, { lineWidth: 120, noRefs: true }), "utf8");
  return { written: true, skipped: false };
}

/** Pick the project from --project, SPECDOJO_PROJECT, current_project, then the first entry. */
export function selectViewpointsProject(
  config: SpecDojoConfig,
  projectOption?: string,
): { projectId: string; project: SpecDojoProjectConfig } {
  const projectId =
    projectOption?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    config.current_project?.trim() ||
    Object.keys(config.projects)[0] ||
    "";
  if (!projectId) throw new Error("No project specified. Use --project <id>.");
  const project = config.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  return { projectId, project };
}

/**
 * Write the project's review viewpoints overlay at `viewpoints_path`. Without `viewpoints_path`
 * the project uses the packaged common viewpoints and nothing is written.
 */
export function runViewpointsScaffold(opts: {
  projectId?: string;
  force: boolean;
  dryRun: boolean;
}): void {
  const { config } = loadConfig();
  if (!config) throw new Error("specdojo.config.json not found. Run: specdojo config init");
  const { projectId, project } = selectViewpointsProject(config, opts.projectId);
  const commonPath = commonViewpointsPath();

  const viewpointsRel = getProjectViewpointsPath(project);
  if (!viewpointsRel) {
    process.stdout.write(
      `viewpoints_path not set for project '${projectId}'; using ${COMMON_VIEWPOINTS_ID} (${commonPath}).\n`,
    );
    return;
  }

  const outputPath = resolve(specdojoRootDir(), viewpointsRel);
  if (existsSync(outputPath) && !opts.force) {
    process.stdout.write(`Skipped (already exists): ${outputPath}\n`);
    return;
  }
  if (opts.dryRun) {
    // Build the overlay so a broken common viewpoints file still fails the dry run.
    buildViewpointsOverlay(commonPath, projectId);
    process.stdout.write(`Would write: ${outputPath}\n`);
    return;
  }
  scaffoldViewpoints({
    commonPath,
    projectId,
    outputPath,
    force: opts.force,
    locale: getOutputLocale(config),
  });
  process.stdout.write(`Written: ${outputPath}\n`);
}

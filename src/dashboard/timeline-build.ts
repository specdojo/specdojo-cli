import { loadTrackPlan } from "../register/track-plan.js";
import { join } from "node:path";
import { collectCatalogFilesByDomain } from "../shared/catalog-files.js";
import { resolveTimelineCatalogStatus } from "../register/catalog-status.js";
import {
  loadTimelineIndex,
  type CatalogStatus,
  type TimelineIndex,
  type TimelineTrackPlan,
} from "../shared/timeline-index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { dashboardTranslator } from "./messages/index.js";
import { dashboardErrorText, dashboardTableRow } from "./shared.js";

export { collectCatalogFilesByDomain, loadTimelineIndex };
export type { CatalogStatus, TimelineIndex, TimelineTrackPlan };

// 1 つの着手単位。同じ wave のトラックは並行して着手できる。
export type TimelineWave = {
  wave: number;
  tracks: TimelineTrackPlan[];
};

export type CatalogScaffoldPlan = {
  track: string;
  domain: string;
  catalogFile: string;
};

export type TimelineBuildResult = {
  projectId: string;
  waves: TimelineWave[];
  scaffolds: CatalogScaffoldPlan[];
  scheduleReadyTracks: string[];
  errors: string[];
  warnings: string[];
};

// depends_on の未定義参照・循環・order との矛盾を検出する。
export function validateTimelineTracks(tracks: TimelineTrackPlan[]): {
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byTrack = new Map<string, TimelineTrackPlan>();

  for (const track of tracks) {
    if (byTrack.has(track.track)) {
      errors.push(`Duplicate track id: ${track.track}`);
      continue;
    }
    byTrack.set(track.track, track);
  }

  for (const track of tracks) {
    for (const dependency of track.depends_on) {
      const target = byTrack.get(dependency);
      if (!target) {
        errors.push(`${track.track}: depends_on refers to undefined track '${dependency}'`);
        continue;
      }
      if (target.order >= track.order) {
        errors.push(
          `${track.track}: depends_on '${dependency}' must have a smaller order ` +
            `(${dependency}=${target.order}, ${track.track}=${track.order})`,
        );
      }
      if (target.catalog_status !== "primary" && track.catalog_status === "primary") {
        warnings.push(
          `${track.track}: catalog is primary while prerequisite '${dependency}' is ` +
            `still ${target.catalog_status}`,
        );
      }
    }
  }

  // 循環検出。order の矛盾検査だけでは自己ループを取りこぼすため独立して行う。
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string, path: string[]): void => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`Cyclic depends_on detected: ${[...path, id].join(" -> ")}`);
      return;
    }
    visiting.add(id);
    for (const dependency of byTrack.get(id)?.depends_on ?? []) {
      if (byTrack.has(dependency)) visit(dependency, [...path, id]);
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const track of tracks) visit(track.track, []);

  return { errors, warnings };
}

// order を主キー、track 名を副キーにして着手 wave へ畳み込む。
export function buildTimelineWaves(tracks: TimelineTrackPlan[]): TimelineWave[] {
  const byOrder = new Map<number, TimelineTrackPlan[]>();
  for (const track of tracks) {
    const group = byOrder.get(track.order);
    if (group) group.push(track);
    else byOrder.set(track.order, [track]);
  }

  return [...byOrder.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, group], index) => ({
      wave: index + 1,
      tracks: [...group].sort((a, b) => a.track.localeCompare(b.track)),
    }));
}

// catalog_status と実カタログの有無から catalog scaffold の対象を決める。
export function buildCatalogScaffoldPlans(
  tracks: TimelineTrackPlan[],
  catalogPath: string,
): { scaffolds: CatalogScaffoldPlan[]; warnings: string[] } {
  const scaffolds: CatalogScaffoldPlan[] = [];
  const warnings: string[] = [];
  const byDomain = collectCatalogFilesByDomain(catalogPath);

  for (const track of tracks) {
    for (const domain of track.domains) {
      const existingFiles = byDomain.get(domain) ?? [];
      const exists = existingFiles.length > 0;

      if (track.catalog_status === "not_started" && exists) {
        warnings.push(
          `${track.track}: catalog_status is not_started but a catalog for domain ` +
            `'${domain}' already exists (${existingFiles.length} file(s))`,
        );
      }
      if (track.catalog_status !== "not_started" && !exists) {
        warnings.push(
          `${track.track}: catalog_status is ${track.catalog_status} but no catalog ` +
            `for domain '${domain}' was found`,
        );
      }
      if (exists) continue;

      scaffolds.push({
        track: track.track,
        domain,
        catalogFile: join(catalogPath, `dct-${domain}.yaml`),
      });
    }
  }

  return { scaffolds, warnings };
}

export function buildTimeline(opts: {
  timelinePath: string;
  catalogPath: string | null;
  registerPath?: string;
  schedulePath?: string;
  projectId?: string;
  repoRoot?: string;
}): TimelineBuildResult {
  const { index, errors: loadErrors } = loadTrackPlan(opts);
  const errors = [...loadErrors];
  const warnings: string[] = [];

  const derived = resolveTimelineCatalogStatus(index.tracks, opts.registerPath);
  index.tracks = derived.tracks;
  warnings.push(...derived.warnings);

  const structure = validateTimelineTracks(index.tracks);
  errors.push(...structure.errors);
  warnings.push(...structure.warnings);

  let scaffolds: CatalogScaffoldPlan[] = [];
  if (opts.catalogPath) {
    const plans = buildCatalogScaffoldPlans(index.tracks, opts.catalogPath);
    scaffolds = plans.scaffolds;
    warnings.push(...plans.warnings);
  } else {
    warnings.push(`catalog_path is not configured; skipped catalog scaffold planning`);
  }

  const scheduleReadyTracks = index.tracks
    .filter((track) => track.catalog_status === "primary")
    .map((track) => track.track)
    .sort((a, b) => a.localeCompare(b));

  return {
    projectId: index.project_id,
    waves: buildTimelineWaves(index.tracks),
    scaffolds,
    scheduleReadyTracks,
    errors,
    warnings,
  };
}

/**
 * The page when the epics, schedule, or catalogs cannot be read. It lists nothing, since a catalog
 * that exists but cannot be read would look like one to create.
 */
export function renderUnreadableCatalogScaffoldMarkdown(
  projectId: string,
  error: unknown,
  options: { locale?: OutputLocale; rootDir?: string } = {},
): string {
  const t = dashboardTranslator(options.locale);
  const reason = dashboardErrorText(error, options.rootDir);
  return [
    `# ${t("catalogScaffold.title")}`,
    "",
    `- project_id: \`${projectId}\``,
    `- ${t("catalogScaffold.unreadable", { reason })}`,
    "",
  ].join("\n");
}

export function renderCatalogScaffoldMarkdown(
  result: TimelineBuildResult,
  locale?: OutputLocale,
): string {
  const t = dashboardTranslator(locale);
  const lines: string[] = [];
  lines.push(`# ${t("catalogScaffold.title")}`);
  lines.push("");
  lines.push(`- project_id: \`${result.projectId}\``);
  lines.push(`- targets: \`${result.scaffolds.length}\``);
  lines.push("");
  lines.push(t("catalogScaffold.description"));
  lines.push("");

  if (result.scaffolds.length === 0) {
    lines.push(t("catalogScaffold.none"));
    lines.push("");
    return lines.join("\n");
  }

  lines.push(dashboardTableRow(["track", "domain", t("column.outputPath"), t("column.command")]));
  lines.push(`| --- | --- | --- | --- |`);
  for (const scaffold of result.scaffolds) {
    lines.push(
      `| \`${scaffold.track}\` | \`${scaffold.domain}\` | \`${scaffold.catalogFile}\` | ` +
        `\`specdojo catalog scaffold --domain ${scaffold.domain}\` |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

import { schemaModelineRef } from "../shared/schema-modeline.js";
import { type Command } from "commander";
import { join, resolve } from "node:path";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { dump } from "../shared/yaml.js";
import {
  getOutputLocale,
  getProjectCatalogPath,
  getProjectRolesPath,
  getProjectSchedulePath,
  getProjectTimelinePath,
  getProjectRegisterPath,
  loadConfig,
  loadEnv,
  loadMemberRoster,
  specdojoRootDir,
  type MemberRoster,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import {
  buildScheduleTrack,
  type BuildResult,
  type GeneratedMilestone,
  type GeneratedTask,
} from "./build.js";
import { readYaml } from "../shared/fs.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { scheduleTranslator } from "./messages/index.js";
import { generateStrategy, writeStrategyFile } from "./strategy-generate.js";
import { buildScheduleIndex } from "../shared/schedule-index.js";
import { legacyScheduleTaskId, scheduleTaskKey } from "../shared/schedule-task-id.js";

type ResolvedScheduleContext = {
  schedulePath: string;
  baseDir: string;
  projectId: string;
  catalogPath: string | null;
  timelinePath: string;
  rolesPath?: string;
  project: SpecDojoProjectConfig;
  locale: OutputLocale;
};

function resolveSchedulePath(opts: { project?: string }): ResolvedScheduleContext {
  loadEnv();
  const { config, configPath } = loadConfig();
  const baseDir = specdojoRootDir();

  const projectId =
    opts.project?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    (config ? Object.keys(config.projects)[0] : "");

  if (!config) {
    throw new Error(`schedule commands require specdojo.config.json.\nRun: specdojo config init`);
  }
  if (!projectId) {
    throw new Error(`No project specified. Use --project <id> or SPECDOJO_PROJECT.`);
  }

  const project = config.projects[projectId];
  if (!project) {
    throw new Error(`Unknown project: ${projectId} (check ${configPath})`);
  }

  if (!project.schedule_path?.trim()) {
    throw new Error(`schedule_path not set for project '${projectId}' in ${configPath}.`);
  }

  const catalogPath = getProjectCatalogPath(project);
  const rolesPath = getProjectRolesPath(project);
  return {
    schedulePath: resolve(baseDir, getProjectSchedulePath(project)),
    baseDir,
    projectId,
    catalogPath: catalogPath ? resolve(baseDir, catalogPath) : null,
    timelinePath: resolve(baseDir, getProjectTimelinePath(project)),
    ...(rolesPath ? { rolesPath } : {}),
    project,
    locale: getOutputLocale(config),
  };
}

export type ProjectMilestoneBuild = {
  milestones: GeneratedMilestone[];
  errors: string[];
  warnings: string[];
};

export function collectProjectMilestones(
  schedulePath: string,
  baseDir: string,
  projectId: string,
  prebuilt?: { strategyPath: string; result: BuildResult },
  roster?: MemberRoster | null,
  locale?: OutputLocale,
): ProjectMilestoneBuild {
  const milestones: GeneratedMilestone[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const owners = new Map<string, string>();
  const prebuiltPath = prebuilt ? resolve(prebuilt.strategyPath) : undefined;
  const existingTasks = prebuilt ? [...buildScheduleIndex(schedulePath).nodes.values()] : [];
  const strategyFiles = readdirSync(schedulePath)
    .filter((file) => /^sch-strategy-.+\.yaml$/.test(file))
    .sort();

  for (const file of strategyFiles) {
    const strategyPath = join(schedulePath, file);
    let result: BuildResult;
    try {
      result =
        prebuilt && prebuiltPath === resolve(strategyPath)
          ? prebuilt.result
          : buildScheduleTrack(strategyPath, baseDir, roster, !prebuilt, locale);
    } catch (error) {
      errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    warnings.push(...result.warnings.map((warning) => `${file}: ${warning}`));
    errors.push(...result.errors.map((error) => `${file}: ${error}`));
    if (result.errors.length > 0) continue;
    if (result.projectId !== projectId) {
      errors.push(
        `${file}: project id '${result.projectId}' does not match requested project '${projectId}'`,
      );
      continue;
    }

    // A single-track rebuild must not change references into other saved tracks. They can
    // use their saved IDs; newly added combinations in the target track use its new IDs.
    const savedByKey = new Map(
      existingTasks
        .filter(
          (node) =>
            node.kind === "task" &&
            resolve(node.schedule_file) === resolve(schedulePath, `sch-track-${result.track}.yaml`),
        )
        .map((node) => [scheduleTaskKey(node), node.id]),
    );
    const savedIds = new Map(
      prebuiltPath !== resolve(strategyPath)
        ? result.tasks.map((task) => [
            task.id ?? legacyScheduleTaskId(result.track, task),
            savedByKey.get(scheduleTaskKey(task)) ??
              task.id ??
              legacyScheduleTaskId(result.track, task),
          ])
        : [],
    );
    for (const generatedMilestone of result.milestones) {
      const milestone = {
        ...generatedMilestone,
        depends_on: generatedMilestone.depends_on.map((id) => savedIds.get(id) ?? id),
      };
      const previousOwner = owners.get(milestone.id);
      if (previousOwner) {
        errors.push(
          `Duplicate milestone ID '${milestone.id}' generated by ${previousOwner} and ${file}`,
        );
        continue;
      }
      owners.set(milestone.id, file);
      milestones.push(milestone);
    }
  }

  return { milestones, errors, warnings };
}

const TRACK_SCHEMA = "docs/specdojo/schemas/v1/sch-track.schema.yaml";
const MILESTONES_SCHEMA = "docs/specdojo/schemas/v1/sch-milestones.schema.yaml";

/**
 * 生成した YAML の先頭へ schema modeline を付ける。validate:schema は modeline から schema を
 * 解決するため、yaml.dump の結果だけを書き出すと再生成のたびに検証対象から外れる。
 */
export function withSchemaModeline(outFile: string, schemaPath: string, body: string): string {
  const schemaRef = schemaModelineRef(outFile, schemaPath);
  return `# yaml-language-server: $schema=${schemaRef}\n${body}`;
}

export function updateMilestonesFile(
  schedulePath: string,
  projectId: string,
  newMilestones: GeneratedMilestone[],
  dryRun: boolean,
): { added: string[]; updated: string[]; removed: string[]; fileCreated: boolean } {
  const filePath = join(schedulePath, "sch-milestones.yaml");
  if (newMilestones.length === 0 && !existsSync(filePath))
    return { added: [], updated: [], removed: [], fileCreated: false };

  const added: string[] = [];
  const updated: string[] = [];
  let fileCreated = false;

  let doc: Record<string, unknown>;

  if (existsSync(filePath)) {
    const parsed = readYaml(filePath);
    if (!parsed || typeof parsed !== "object") {
      throw new Error(`${filePath}: invalid or empty YAML`);
    }
    doc = parsed as Record<string, unknown>;
    if (!Array.isArray(doc.milestones)) doc.milestones = [];
    // Status is human-managed after creation; rebuilding generated content must preserve it.
  } else {
    doc = {
      kind: "milestones",
      id: `${projectId}:sch-milestones`,
      type: "project",
      status: "draft",
      version: 1,
      project_id: projectId,
      settings: {},
      milestones: [],
    };
    fileCreated = true;
  }

  const previous = doc.milestones as Array<Record<string, unknown>>;
  const previousIds = new Set(previous.map((entry) => String(entry?.id ?? "")));
  const newIds = new Set(newMilestones.map((m) => m.id));
  const removed: string[] = [];
  for (const entry of previous) {
    const id = String(entry?.id ?? "");
    if (!newIds.has(id)) removed.push(id);
  }

  for (const m of newMilestones) {
    if (previousIds.has(m.id)) updated.push(m.id);
    else added.push(m.id);
  }

  // Keep the established presentation order for milestones that still exist, while replacing
  // every field from the freshly generated definitions. Newly generated IDs are appended in the
  // deterministic all-strategy order so adding a track does not move existing track sections.
  const generatedById = new Map(newMilestones.map((milestone) => [milestone.id, milestone]));
  const orderedMilestones: GeneratedMilestone[] = [];
  for (const entry of previous) {
    const id = String(entry?.id ?? "");
    const generated = generatedById.get(id);
    if (!generated) continue;
    orderedMilestones.push(generated);
    generatedById.delete(id);
  }
  for (const milestone of newMilestones) {
    if (!generatedById.has(milestone.id)) continue;
    orderedMilestones.push(milestone);
    generatedById.delete(milestone.id);
  }
  doc.milestones = orderedMilestones.map((milestone) => ({ ...milestone }));

  const outYaml = withSchemaModeline(
    filePath,
    MILESTONES_SCHEMA,
    dump(doc, { lineWidth: 120, noRefs: true }),
  );

  if (dryRun) {
    const label = fileCreated ? "created" : "updated";
    process.stdout.write(`\n# --- (dry-run) sch-milestones.yaml (${label}) ---\n`);
    process.stdout.write(outYaml);
  } else {
    writeFileSync(filePath, outYaml, "utf8");
  }

  return { added, updated, removed, fileCreated };
}

function printCommandError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stdout.write(message + "\n");
  process.exitCode = 1;
}

function addProjectOption(cmd: Command): Command {
  return cmd.option("--project <projectId>", "Project id in specdojo.config.json");
}

export function createScheduleTrackDocument(input: {
  projectId: string;
  track: string;
  status: string;
  startDate: string | null;
  tasks: GeneratedTask[];
  retiredTaskIds?: string[];
  locale?: OutputLocale;
}): Record<string, unknown> {
  return {
    kind: "track",
    id: `${input.projectId}:sch-track-${input.track}`,
    type: "project",
    status: input.status,
    title: scheduleTranslator(input.locale)("track.title", { track: input.track }),
    rulebook: "specdojo:sch-rulebook",
    version: 1,
    project_id: input.projectId,
    track: input.track,
    settings: input.startDate !== null ? { start_date: input.startDate } : {},
    tasks: input.tasks,
    ...(input.retiredTaskIds?.length ? { retired_task_ids: input.retiredTaskIds } : {}),
  };
}

function requireTrack(track: unknown): string {
  const value = typeof track === "string" ? track.trim() : "";
  if (!value) {
    throw new Error(`--track <track> is required (e.g. --track launch).`);
  }
  return value;
}

function printDiff(diff: string[]): void {
  const MAX_DIFF_LINES = 200;
  for (const line of diff.slice(0, MAX_DIFF_LINES)) {
    process.stdout.write(`${line}\n`);
  }
  if (diff.length > MAX_DIFF_LINES) {
    process.stdout.write(`... (${diff.length - MAX_DIFF_LINES} more diff lines)\n`);
  }
}

function collectRepeatable(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

function parseOwnerOverrides(values: string[]): Map<string, string> {
  const owners = new Map<string, string>();
  for (const value of values) {
    const separator = value.indexOf("=");
    const localId = separator >= 0 ? value.slice(0, separator).trim() : "";
    const owner = separator >= 0 ? value.slice(separator + 1).trim() : "";
    if (!localId || !owner) {
      throw new Error(`Invalid --owner '${value}'. Expected <local_id>=<ROLE>.`);
    }
    const previous = owners.get(localId);
    if (previous && previous !== owner) {
      throw new Error(`Conflicting --owner values for '${localId}': '${previous}' and '${owner}'.`);
    }
    owners.set(localId, owner);
  }
  return owners;
}

// `schedule strategy generate` derives approach from strategy intent declarations and grades.
// The generator performs schema, scope, owner, dependency and schedule dry-run validation before
// this command is allowed to replace a file.
function registerScheduleStrategyCommands(sch: Command): void {
  const strategy = sch
    .command("strategy")
    .description("Deterministic sch-strategy-<track>.yaml generation commands");
  const generate = strategy
    .command("generate")
    .description("Generate sch-strategy-<track>.yaml from DCT, Timeline, intents and grades");
  addProjectOption(generate);
  generate.requiredOption("--track <track>", "Track name (e.g. launch)");
  generate.option(
    "--owner <local_id=role>",
    "Owner override for one deliverable (repeatable)",
    collectRepeatable,
    [] as string[],
  );
  generate.option("--default-owner <role>", "Fallback owner for unresolved deliverables");
  generate.option("--gate-owner <role>", "Owner of generated phase gates");
  generate.option("--milestone-owner <role>", "Owner of generated group milestones");
  generate.option("--pass-owner <role>", "Owner of a generated cross-deliverable pass");
  generate.option(
    "--no-bootstrap-ordering",
    "Do not make non-bootstrap deliverables wait for representative bootstrap deliverables",
  );
  generate.option(
    "--force",
    "Overwrite an existing strategy after showing a reviewable diff",
    false,
  );
  generate.option("--dry-run", "Validate and show the diff without writing", false);
  generate.action((opts) => {
    try {
      const context = resolveSchedulePath(opts);
      const track = requireTrack(opts.track);
      if (!context.catalogPath) {
        throw new Error(`catalog_path not set for project '${context.projectId}'.`);
      }
      const registerPath = getProjectRegisterPath(context.project);
      const result = generateStrategy({
        repoRoot: context.baseDir,
        schedulePath: context.schedulePath,
        catalogPath: context.catalogPath,
        timelinePath: context.timelinePath,
        ...(registerPath ? { registerPath: resolve(context.baseDir, registerPath) } : {}),
        ...(context.rolesPath ? { rolesPath: context.rolesPath } : {}),
        projectId: context.projectId,
        track,
        ownerOverrides: parseOwnerOverrides(opts.owner as string[]),
        ...(typeof opts.defaultOwner === "string"
          ? { defaultOwner: opts.defaultOwner.trim() }
          : {}),
        ...(typeof opts.gateOwner === "string" ? { gateOwner: opts.gateOwner.trim() } : {}),
        ...(typeof opts.milestoneOwner === "string"
          ? { milestoneOwner: opts.milestoneOwner.trim() }
          : {}),
        ...(typeof opts.passOwner === "string" ? { passOwnerOverride: opts.passOwner.trim() } : {}),
        bootstrapOrdering: opts.bootstrapOrdering !== false,
        locale: context.locale,
      });
      for (const warning of result.warnings) process.stdout.write(`WARN:  ${warning}\n`);
      for (const error of result.errors) process.stdout.write(`ERROR: ${error}\n`);
      if (result.errors.length > 0 || !result.doc) {
        process.stdout.write(`Not written (${track}): validation failed.\n`);
        process.exitCode = 1;
        return;
      }

      const written = writeStrategyFile({
        schedulePath: context.schedulePath,
        track,
        content: result.content,
        repoRoot: context.baseDir,
        force: !!opts.force,
        dryRun: !!opts.dryRun,
      });
      const summary = `${result.taskCount} tasks, ${result.milestoneIds.length} milestones`;
      if (written.written) {
        process.stdout.write(
          `${opts.force ? "Updated" : "Created"}: ${written.path} (${summary})\n`,
        );
        return;
      }
      if (written.skippedReason === "unchanged") {
        process.stdout.write(`Unchanged: ${written.path} (${summary})\n`);
        return;
      }
      if (written.skippedReason === "dry-run") {
        process.stdout.write(`Dry-run (not written): ${written.path} (${summary})\n`);
        printDiff(written.diff);
        return;
      }
      process.stdout.write(
        `Skipped (already exists; use --force to overwrite): ${written.path}\n` +
          `Review the diff below before overwriting.\n`,
      );
      printDiff(written.diff);
    } catch (error) {
      printCommandError(error);
    }
  });
}

export function printSchedulePaths(opts: { project?: string }): void {
  try {
    const { schedulePath } = resolveSchedulePath(opts);
    process.stdout.write(`schedule-path: ${schedulePath}\n`);

    if (!existsSync(schedulePath)) {
      process.stdout.write(`(path does not exist)\n`);
      return;
    }

    const files = readdirSync(schedulePath)
      .filter((f) => /^sch-.+\.yaml$/.test(f))
      .sort();
    const strategyFiles = files.filter((f) => f.startsWith("sch-strategy-"));
    const trackFiles = files.filter((f) => f.startsWith("sch-track-"));

    process.stdout.write(`strategy-files:\n`);
    if (strategyFiles.length === 0) {
      process.stdout.write(`  (none)\n`);
    } else {
      for (const f of strategyFiles) process.stdout.write(`  - ${f}\n`);
    }

    process.stdout.write(`track-files:\n`);
    if (trackFiles.length === 0) {
      process.stdout.write(`  (none)\n`);
    } else {
      for (const f of trackFiles) process.stdout.write(`  - ${f}\n`);
    }
  } catch (error) {
    printCommandError(error);
  }
}

export function registerScheduleCommands(program: Command): void {
  const sch = program.command("schedule").description("Schedule build commands");

  const bcmd = sch
    .command("build", { hidden: true })
    .description("Internal compatibility entry for build --only schedule");
  addProjectOption(bcmd);
  bcmd.requiredOption("--track <track>", "Track name (e.g. launch)");
  bcmd.option("--force", "Overwrite existing sch-track-<track>.yaml", false);
  bcmd.option("--dry-run", "Print generated YAML to stdout without writing", false);
  bcmd.action((opts) => {
    try {
      const { schedulePath, baseDir, project, locale } = resolveSchedulePath(opts);
      const roster = loadMemberRoster(baseDir, project);
      const track = opts.track.trim();

      const strategyFile = join(schedulePath, `sch-strategy-${track}.yaml`);
      if (!existsSync(strategyFile)) {
        throw new Error(`Strategy file not found: ${strategyFile}`);
      }

      const outFile = join(schedulePath, `sch-track-${track}.yaml`);
      if (existsSync(outFile) && !opts.force && !opts.dryRun) {
        throw new Error(
          `${outFile} already exists. Use --force to overwrite or --dry-run to preview.`,
        );
      }

      const targetResult = buildScheduleTrack(strategyFile, baseDir, roster, true, locale);
      const { projectId, status, startDate, tasks, errors } = targetResult;

      for (const e of errors) process.stdout.write(`ERROR: ${e}\n`);

      if (errors.length > 0) {
        process.exitCode = 1;
        return;
      }

      const projectMilestones = collectProjectMilestones(
        schedulePath,
        baseDir,
        projectId,
        {
          strategyPath: strategyFile,
          result: targetResult,
        },
        roster,
        locale,
      );
      for (const w of projectMilestones.warnings) process.stdout.write(`WARN: ${w}\n`);
      for (const e of projectMilestones.errors) process.stdout.write(`ERROR: ${e}\n`);
      if (projectMilestones.errors.length > 0) {
        process.exitCode = 1;
        return;
      }

      const outDoc = createScheduleTrackDocument({
        projectId,
        track,
        status,
        startDate,
        tasks,
        retiredTaskIds: targetResult.retiredTaskIds,
        locale,
      });

      const outYaml = withSchemaModeline(
        outFile,
        TRACK_SCHEMA,
        dump(outDoc, {
          lineWidth: 120,
          quoteStyle: "double" as const,
          forceQuotes: false,
          noRefs: true,
        }),
      );

      if (opts.dryRun) {
        process.stdout.write(outYaml);
        process.stdout.write(`\n# dry-run: ${tasks.length} tasks — not written to disk\n`);
        updateMilestonesFile(schedulePath, projectId, projectMilestones.milestones, true);
        return;
      }

      writeFileSync(outFile, outYaml, "utf8");
      process.stdout.write(`Generated: ${outFile} (${tasks.length} tasks)\n`);

      const milestonesFile = join(schedulePath, "sch-milestones.yaml");
      if (projectMilestones.milestones.length > 0 || existsSync(milestonesFile)) {
        const { added, updated, removed, fileCreated } = updateMilestonesFile(
          schedulePath,
          projectId,
          projectMilestones.milestones,
          false,
        );
        const verb = fileCreated ? "Created" : "Updated";
        const detail = [
          ...added.map((id) => `added ${id}`),
          ...updated.map((id) => `updated ${id}`),
          ...removed.map((id: string) => `removed ${id}`),
        ].join(", ");
        process.stdout.write(`${verb}: ${milestonesFile} (${detail})\n`);
      }
    } catch (error) {
      printCommandError(error);
    }
  });

  registerScheduleStrategyCommands(sch);
}

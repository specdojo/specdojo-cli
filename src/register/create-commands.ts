import { normalizeRegisterInput } from "./input.js";
import { applyTicketSections, pairSectionOptions, validateSectionFile } from "./section.js";
import type { Command, OptionValues } from "commander";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { APPROACHES, type Approach } from "../shared/agent-types.js";
import { appendRegisterEvent, buildRegisterEvent, registerEventFilePath } from "./events.js";
import { nowUtcTimestamp } from "./date.js";
import {
  readRegisterItemContent,
  CELL_NONE,
  CELL_TODO,
  VALID_PRIORITIES,
  VALID_DIFFICULTIES,
  VALID_STATUSES,
  VALID_TYPES,
  VALID_COMMIT_TYPES,
  COMMIT_SCOPE_RE,
  PJR_ID_RE,
} from "./item.js";
import { resolveSpecdojoTemplatePath } from "../docs/template-resolution.js";
import { registerTemplateRoots } from "./core.js";
import type { RegisterAddFields, RegisterCommandDependencies } from "./command-types.js";
import type { RegisterBatchSection } from "./batch.js";
import {
  assertReadOnlyWithoutTargets,
  validateRegisterApproachTargetsForProject,
} from "./approach.js";
import { normalizeDependsOn, validateRegisterDependencies } from "./dependency.js";
import { normalizeDerivedFrom, validateDerivedFrom } from "./derivation.js";
import { delegateExternalRegisterAdd } from "./external-project.js";
import { resolveRegisterOriginProject } from "./cross-project.js";
import { validateRegisterDomains, validateRegisterStartOn, validateRegisterTrack } from "./epic.js";
import { addOwnerMismatchOption, checkDecisionOwner } from "./owner-mismatch.js";
import { isAuthoringApproach } from "../kata/authoring.js";
import {
  assertBatchOnly,
  collectTarget,
  normalizedSources,
  normalizedTargets,
  runBatch,
  warnLegacyAuthoringSources,
  type RegisterMutation,
} from "./command-options.js";
import { missingExecSettings, prepareExecSettingsCommand } from "../shared/exec-settings-files.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { registerTranslator } from "./messages/index.js";
import {
  assertReadableTopic,
  findTicketFileReadDeny,
  printUnreadableTicketWarning,
  readableDerivedTopic,
} from "./topic-readability.js";

export { registerUpdateCommand } from "./update-command.js";

// `--batch` の項目で指定する単体のオプション。`--batch` と同時に指定すると、どちらが効くか曖昧になる。
const ADD_ITEM_OPTIONS = [
  "type",
  "track",
  "domain",
  "title",
  "input",
  "description",
  "priority",
  "difficulty",
  "status",
  "owner",
  "registered",
  "due",
  "startOn",
  "completed",
  "conclusion",
  "targetPath",
  "targetRulebook",
  "approach",
  "target",
  "source",
  "from",
  "dependsOn",
  "commitType",
  "commitScope",
  "readOnly",
  "id",
  "topic",
  "section",
  "sectionFile",
];

/**
 * agent の名簿か実行の設定が無ければ、標準エラーに 1 行で知らせる（PJR-Q29S）。起票は済んでいるため、
 * 設定を調べられないときは何も出さず、成否を変えない。
 */
function noticeMissingExecSettings(resolveProjectId: () => string): void {
  try {
    const rootDir = specdojoRootDir();
    const { config } = loadConfig(rootDir);
    const projectId = resolveProjectId();
    const missing = missingExecSettings(rootDir, config, projectId);
    if (missing.length === 0) return;
    const t = registerTranslator(getOutputLocale(config));
    const message = t("execSettings.missing", {
      files: missing.join(", "),
      command: prepareExecSettingsCommand(projectId),
    });
    process.stderr.write(`${message}\n`);
  } catch {
    // 案内のための確認なので、失敗しても起票の結果に影響させない。
  }
}

export function registerCreateCommands(
  reg: Command,
  dependencies: RegisterCommandDependencies,
): void {
  const {
    addProjectOption,
    addRegisterCommitOptions,
    atomicWriteFile,
    buildRegisterItemContent,
    derivedTopicNeedsWarning,
    generateDerivedViewFiles,
    loadRegisterItems,
    parseRegisterTimestampOption,
    planRegisterItem,
    printCommandError,
    printDerivedTopicWarning,
    registerEventActor,
    registerTopicPattern,
    resolveRegisterPaths,
    runRegisterMutation,
    slugify,
    writeDerivedViews,
  } = dependencies;

  // --- scaffold ---
  const scaffoldCmd = reg
    .command("scaffold")
    .description("Initialize the register directory and generate its views");
  addProjectOption(scaffoldCmd);
  scaffoldCmd.option("--dry-run", "Print generated content to stdout without writing", false);
  scaffoldCmd.action((opts) => {
    try {
      const paths = resolveRegisterPaths(opts);

      if (opts.dryRun) {
        for (const view of generateDerivedViewFiles(paths, "all")) {
          process.stdout.write(`=== ${view.path} ===\n${view.content}\n\n`);
        }
        return;
      }

      mkdirSync(paths.projectRegisterPath, { recursive: true });
      process.stdout.write(`Created: ${paths.projectRegisterPath}/\n`);

      for (const view of writeDerivedViews(paths, "all")) {
        process.stdout.write(`Generated: ${view.path}\n`);
      }
    } catch (error) {
      printCommandError(error);
    }
  });

  // --- add ---
  // 指定を足すときは、別リポジトリの project への起票（external-project.ts）での扱いも決める。
  const addCmd = reg.command("add").description("Add a new item to pjr-index.md");
  addProjectOption(addCmd);
  addCmd.option(
    "--batch <file>",
    "YAML file listing several items (items: [{type, title, ...}]); records them in one register write and one commit",
  );
  addCmd.option(
    "--type <type>",
    `Item type: ${VALID_TYPES.join(" | ")} (required without --batch)`,
  );
  addCmd.option("--track <track>", "Track governed by an epic (required for epic)");
  addCmd.option(
    "--domain <domain>",
    "Catalog domain governed by an epic (repeatable)",
    collectTarget,
  );
  addCmd.option("--title <title>", "Short title for the item (required without --batch)");
  addCmd.option("--input <text>", "Premise recorded in the ticket (repeatable)", collectTarget);
  addCmd.option("--description <text>", "Description shown in the list", "_TODO_");
  addCmd.option("--priority <priority>", `Priority: ${VALID_PRIORITIES.join(" | ")}`, "medium");
  addCmd.option("--difficulty <difficulty>", `Difficulty: ${VALID_DIFFICULTIES.join(" | ")}`);
  addCmd.option("--status <status>", `Status: ${VALID_STATUSES.join(" | ")}`, "open");
  addCmd.option("--owner <owner>", "Owner or role", "_TODO_");
  addCmd.option(
    "--registered <datetime>",
    "Registration date-time (RFC 3339 with time zone, or _TODO_; defaults to now in UTC)",
  );
  addCmd.option("--due <date>", "Due date (YYYY-MM-DD, -, or _TODO_)", "_TODO_");
  addCmd.option("--start-on <date>", "Planned epic start date (YYYY-MM-DD; - omits)");
  addCmd.option(
    "--completed <datetime>",
    "Completion date-time (RFC 3339 with time zone, or -)",
    "-",
  );
  addCmd.option("--conclusion <text>", "Conclusion or resolution summary", "-");
  addCmd.option("--target-path <path>", "Repository-relative deliverable file path");
  addCmd.option("--target-rulebook <doc-id>", "Deliverable rulebook id (new id for bootstrap)");
  addCmd.option("--approach <approach>", `Execution approach: ${APPROACHES.join(" | ")}`);
  addCmd.option(
    "--target <target>",
    "Document id, domain:<id> for catalog-planning, or track:<id> for strategy-planning (repeatable)",
    collectTarget,
  );
  addCmd.option(
    "--source <ref>",
    "Read-only exemplar for *-authoring (repeatable: doc id, path, or <repo>:<path>)",
    collectTarget,
  );
  addCmd.option(
    "--from <item-id>",
    "Register item this item derives from (repeatable)",
    collectTarget,
  );
  addCmd.option(
    "--depends-on <item-id>",
    "Predecessor item ID (repeatable; use - to remove)",
    collectTarget,
  );
  addCmd.option(
    "--commit-type <type>",
    `Conventional Commits type: ${VALID_COMMIT_TYPES.join(" | ")}`,
  );
  addCmd.option("--commit-scope <scope>", "Conventional Commits scope");
  addCmd.option(
    "--read-only",
    "Investigation only: the run changes nothing but the ticket and its run records (cannot be combined with --approach, --target, --target-path, --target-rulebook, or --source)",
  );
  addCmd.option("--id <id>", "Display ID (e.g., PJR-0061); auto-incremented if omitted");
  addCmd.option(
    "--topic <topic>",
    "Topic slug for ticket filename; derived from --title if omitted",
  );
  addCmd.option(
    "--section <name>",
    "Ticket section to fill from the paired --section-file (repeatable, paired in order)",
    collectTarget,
  );
  addCmd.option(
    "--section-file <path>",
    "Markdown file with the body of the paired --section (repeatable)",
    collectTarget,
  );
  addCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  addCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  addOwnerMismatchOption(addCmd);
  addCmd.option(
    "--origin-project <projectId>",
    "Project that sends this item; recorded as origin_project in the add event (set automatically when --project names another project)",
  );
  addCmd.option(
    "--origin-repository <name>",
    "Repository of --origin-project when it is another repository; recorded as origin_repository in the add event (set automatically from repository_name in the config or the directory name when --project names an external project)",
  );
  addCmd.option("--force", "Overwrite existing ticket file", false);
  addCmd.option(
    "--dry-run",
    "Print the generated item file without writing (the ID shown is provisional)",
    false,
  );
  addRegisterCommitOptions(addCmd);
  const buildAddMutation =
    (opts: OptionValues, callerDirectory: string): RegisterMutation =>
    ({ paths, assertCommitTargetsClean }) => {
      const explicitId = opts.id?.trim() || undefined;
      const explicitTopic = opts.topic?.trim();
      let topic = explicitTopic || slugify(opts.title);
      if (!registerTopicPattern.test(topic)) {
        throw new Error(
          `Invalid topic: "${topic}". Must use lowercase letters, numbers, and single hyphens`,
        );
      }
      // agent が読めない名前は、明示された topic なら止め、導いた topic なら原因の語を除く。
      const ticketLocation = {
        settingsRoot: specdojoRootDir(callerDirectory),
        ticketRoot: specdojoRootDir(),
        registerPath: paths.projectRegisterPath,
      };
      const validExplicitId = explicitId && PJR_ID_RE.test(explicitId) ? explicitId : undefined;
      if (explicitTopic) {
        assertReadableTopic({ ...ticketLocation, id: validExplicitId ?? "PJR-0000" }, topic);
      } else {
        topic = readableDerivedTopic({ ...ticketLocation, id: "PJR-0000" }, topic);
        if (validExplicitId) {
          topic = readableDerivedTopic({ ...ticketLocation, id: validExplicitId }, topic);
        }
      }
      const warnAboutDerivedTopic =
        !explicitTopic &&
        (topic !== slugify(opts.title) || derivedTopicNeedsWarning(opts.title, topic));

      const registeredAt = parseRegisterTimestampOption(opts.registered, "registered", CELL_TODO);
      const completedAt = parseRegisterTimestampOption(opts.completed, "completed", CELL_NONE);
      if (
        opts.difficulty !== undefined &&
        !(VALID_DIFFICULTIES as readonly string[]).includes(opts.difficulty)
      ) {
        throw new Error(
          `Invalid difficulty: "${opts.difficulty}". Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
        );
      }
      if (
        opts.commitType !== undefined &&
        !(VALID_COMMIT_TYPES as readonly string[]).includes(opts.commitType)
      ) {
        throw new Error(
          `Invalid commit type: "${opts.commitType}". Must be one of: ${VALID_COMMIT_TYPES.join(", ")}`,
        );
      }
      const commitScope = opts.commitScope?.trim();
      if (commitScope !== undefined && !COMMIT_SCOPE_RE.test(commitScope)) {
        throw new Error(`Invalid commit scope: "${commitScope}". Must match ${COMMIT_SCOPE_RE}`);
      }
      if (opts.target?.some((target: string) => target.trim() === "-")) {
        throw new Error("--target - is only valid with register update");
      }
      const rawTargets = normalizedTargets(opts.target);
      const authoring = isAuthoringApproach(opts.approach);
      const legacySources = authoring ? (rawTargets ?? []).slice(1) : [];
      if (legacySources.length > 0) warnLegacyAuthoringSources("add");
      const targets = authoring ? rawTargets?.slice(0, 1) : rawTargets;
      const explicitSources = normalizedSources(opts.source);
      const sources =
        legacySources.length > 0 || explicitSources
          ? [...new Set([...legacySources, ...(explicitSources ?? [])])]
          : undefined;
      validateRegisterApproachTargetsForProject({
        projectId: paths.projectId,
        ...(opts.approach !== undefined ? { approach: opts.approach } : {}),
        ...(opts.targetPath !== undefined ? { targetPath: opts.targetPath.trim() } : {}),
        ...(opts.targetRulebook !== undefined
          ? { targetRulebook: opts.targetRulebook.trim() }
          : {}),
        ...(rawTargets !== undefined ? { targets: rawTargets } : {}),
        ...(explicitSources !== undefined ? { sources: explicitSources } : {}),
        validateTargetsWithoutApproach: opts.target !== undefined || opts.source !== undefined,
      });
      if (opts.readOnly) {
        assertReadOnlyWithoutTargets({ approach: opts.approach, targets: rawTargets });
      }

      const track = opts.track?.trim();
      validateRegisterStartOn(opts.type, opts.startOn, true);
      validateRegisterTrack(paths.projectId, opts.type, track);
      const domains = opts.domain?.map((value: string) => value.trim());
      validateRegisterDomains(opts.type, domains);
      const fields: RegisterAddFields = {
        ...(domains !== undefined ? { domains } : {}),
        ...(track !== undefined ? { track } : {}),
        type: opts.type,
        title: opts.title,
        description: opts.description,
        inputs: normalizeRegisterInput(opts.input),
        priority: opts.priority,
        ...(opts.difficulty !== undefined ? { difficulty: opts.difficulty } : {}),
        status: opts.status,
        owner: opts.owner,
        registeredAt: registeredAt ?? nowUtcTimestamp(),
        ...(opts.startOn !== undefined && opts.startOn !== "-" ? { startOn: opts.startOn } : {}),
        due: opts.due,
        completedAt: completedAt ?? CELL_NONE,
        conclusion: opts.conclusion,
        ...(opts.approach !== undefined ? { approach: opts.approach as Approach } : {}),
        ...(targets !== undefined ? { targets } : {}),
        ...(opts.targetPath !== undefined ? { targetPath: opts.targetPath.trim() } : {}),
        ...(opts.targetRulebook !== undefined
          ? { targetRulebook: opts.targetRulebook.trim() }
          : {}),
        ...(sources !== undefined ? { sources } : {}),
        ...(opts.commitType !== undefined ? { commitType: opts.commitType } : {}),
        ...(commitScope !== undefined ? { commitScope } : {}),
        ...(opts.readOnly ? { readOnly: true as const } : {}),
      };
      const templatePath = resolveSpecdojoTemplatePath(
        `pjr-${opts.type}-template.md`,
        registerTemplateRoots(paths.locale),
      );

      const {
        assignedId: displayId,
        ticketFilename,
        readDeny,
      } = planRegisterItem({
        existingIds: loadRegisterItems(paths).map((view) => view.id),
        explicitId,
        fields,
        topic,
        findReadDeny: (filename) => findTicketFileReadDeny(ticketLocation, filename),
      });
      const derivedFrom = normalizeDerivedFrom(opts.from, { allowRemove: false });
      validateDerivedFrom({
        projectId: paths.projectId,
        itemId: displayId,
        derivedFrom,
      });
      if (derivedFrom !== undefined) fields.derivedFrom = derivedFrom;
      fields.dependsOn = normalizeDependsOn(opts.dependsOn);

      const sections = [
        ...pairSectionOptions(opts.section, opts.sectionFile).map((section) => ({
          name: section.name,
          content: validateSectionFile(section.file, callerDirectory),
        })),
        ...((opts.sectionContents as RegisterBatchSection[] | undefined) ?? []),
      ];
      const ticketPath = join(paths.projectRegisterPath, ticketFilename);
      const content = applyTicketSections(
        buildRegisterItemContent({
          projectId: paths.projectId,
          displayId,
          topic,
          fields,
          templatePath,
        }),
        sections,
      );
      const dependencyItem = readRegisterItemContent(content, ticketFilename)?.item;
      if (!dependencyItem) throw new Error(`Failed to read item ${displayId}`);
      validateRegisterDependencies(paths, dependencyItem);
      const originProject = opts.originProject?.trim();
      const originRepository = opts.originRepository?.trim();
      if (originRepository && !originProject) {
        throw new Error("--origin-repository requires --origin-project");
      }
      const eventActor = registerEventActor(opts, { command: "add", itemType: opts.type });
      const addEvent = buildRegisterEvent({
        afterContent: content,
        filename: ticketFilename,
        timeZone: paths.registerDateTimeZone,
        action: "add",
        actor: eventActor,
        reason: checkDecisionOwner({
          paths,
          item: { id: displayId, type: opts.type, owner: opts.owner, status: opts.status },
          opts,
          actor: eventActor,
          reason: opts.reason?.trim() || "item added",
        }),
        // 受け手の project 自身を起票元として残さない。ただし別のリポジトリの同じ ID の project
        // から来た起票（origin_repository がある）は、受信箱で見分けるため残す（PJR-ERGC）。
        ...(originProject && (originProject !== paths.projectId || originRepository)
          ? { originProject, ...(originRepository ? { originRepository } : {}) }
          : {}),
      });
      if (!addEvent) throw new Error(`Failed to build add event for ${displayId}`);
      if (opts.dryRun) {
        process.stdout.write(`Would create ${ticketPath}:\n${content}\n`);
        process.stdout.write(
          `Would create ${registerEventFilePath(paths.projectRegisterPath, displayId)}:\n` +
            `${appendRegisterEvent(undefined, addEvent, registerEventFilePath(paths.projectRegisterPath, displayId))}\n`,
        );
        process.stdout.write(
          `Note: ${displayId} is provisional. A real add assigns a new random ID, so do not copy it ` +
            `into a commit message; write {id} in --commit -m (for example "Refs: {id}") and it is ` +
            `replaced with the actual ID.\n`,
        );
        if (warnAboutDerivedTopic) printDerivedTopicWarning(topic);
        if (readDeny) {
          printUnreadableTicketWarning(ticketLocation, ticketFilename, displayId, readDeny);
        }
        return { id: displayId, title: opts.title };
      }

      if (!opts.force && existsSync(ticketPath)) {
        throw new Error(`Item file already exists (use --force to overwrite): ${ticketPath}`);
      }
      const eventPath = registerEventFilePath(paths.projectRegisterPath, displayId);
      assertCommitTargetsClean([ticketPath, eventPath]);
      if (!opts.force && existsSync(eventPath)) {
        throw new Error(
          `Register event file already exists (use --force to overwrite): ${eventPath}`,
        );
      }

      mkdirSync(paths.projectRegisterPath, { recursive: true });
      atomicWriteFile(ticketPath, content);
      atomicWriteFile(eventPath, appendRegisterEvent(undefined, addEvent, eventPath));
      process.stdout.write(`Created: ${ticketPath} (added ${displayId})\n`);
      process.stdout.write(`Created: ${eventPath}\n`);

      if (existsSync(paths.pjrIndexPath)) {
        for (const view of writeDerivedViews(paths, "all")) {
          process.stdout.write(`Generated: ${view.path}\n`);
        }
      }
      if (warnAboutDerivedTopic) printDerivedTopicWarning(topic);
      if (readDeny) {
        printUnreadableTicketWarning(ticketLocation, ticketFilename, displayId, readDeny);
      }
      return { id: displayId, title: opts.title };
    };

  addCmd.action(async (opts, command: Command) => {
    try {
      if (opts.batch !== undefined) assertBatchOnly(command, ADD_ITEM_OPTIONS, "add");
      // 別の project への起票は、起票した側を add event に残す。受け手の受信箱がこれで
      // よそから来た項目を見分ける（PJR-H9JD）。明示した --origin-project を優先する。
      if (opts.originProject === undefined) {
        const origin = resolveRegisterOriginProject(opts.project);
        if (origin) opts.originProject = origin;
      }
      if (delegateExternalRegisterAdd(opts)) return;
    } catch (error) {
      printCommandError(error);
      return;
    }
    // 同期や別 project の記帳は作業場所を移してから mutate を呼ぶ。利用者が渡したファイルは移る前の cwd から読む。
    const callerDirectory = process.cwd();
    let addedTodo = false;
    const buildMutation = (itemOpts: OptionValues, directory: string): RegisterMutation => {
      const mutate = buildAddMutation(itemOpts, directory);
      return (context) => {
        const result = mutate(context);
        if (itemOpts.type === "todo" && !itemOpts.dryRun) addedTodo = true;
        return result;
      };
    };
    const noticeAfterAdd = (): void => {
      // 別のリポジトリからの起票では、起票した人が直す設定ではないため案内しない。
      if (!addedTodo || process.exitCode || opts.originRepository) return;
      noticeMissingExecSettings(() => resolveRegisterPaths(opts).projectId);
    };
    if (opts.batch !== undefined) {
      await runBatch(dependencies, "add", opts, callerDirectory, buildMutation);
      noticeAfterAdd();
      return;
    }
    try {
      for (const key of ["type", "title"]) {
        if (opts[key] === undefined) {
          throw new Error(`required option '--${key} <${key}>' not specified (or use --batch)`);
        }
      }
    } catch (error) {
      printCommandError(error);
      return;
    }
    await runRegisterMutation("add", opts, buildMutation(opts, callerDirectory));
    noticeAfterAdd();
  });
}

import { normalizeRegisterInput } from "./input.js";
import { pairSectionOptions, validateSectionBody, validateSectionFile } from "./section.js";
import {
  validateWorkEdit,
  workEditFromOptions,
  type TicketEdits,
  type WorkEdit,
} from "./ticket-edit.js";
import type { Command, OptionValues } from "commander";
import { inlineCodeAnglePlaceholders } from "../shared/text.js";
import { APPROACHES, type Approach } from "../shared/agent-types.js";
import { registerEventFilePath } from "./events.js";
import {
  REMOVE_REGISTER_ITEM_FIELD,
  VALID_PRIORITIES,
  VALID_DIFFICULTIES,
  VALID_COMMIT_TYPES,
  COMMIT_SCOPE_RE,
  type PjrItem,
  type RegisterItemFieldUpdates,
} from "./item.js";
import type { RegisterCommandDependencies } from "./command-types.js";
import type { RegisterBatchSection } from "./batch.js";
import {
  assertReadOnlyWithoutTargets,
  validateRegisterApproachTargetsForProject,
} from "./approach.js";
import { isAutopilotOnlyUpdate } from "./autopilot-update.js";
import { checkAutopilotApproval, parseApprovalRef } from "../coordinator/approval.js";
import { delegateExternalRegisterUpdate } from "./external-project.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { registerTranslator } from "./messages/index.js";
import { COORDINATOR_REGISTER_ACTOR } from "../shared/specdojo-members.js";
import {
  normalizeDependsOn,
  registerDependencyBlockReason,
  validateRegisterDependencies,
} from "./dependency.js";
import { normalizeDerivedFrom, validateDerivedFrom } from "./derivation.js";
import { validateRegisterDomains, validateRegisterStartOn, validateRegisterTrack } from "./epic.js";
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
import { assertReadableTopic } from "./topic-readability.js";

// `--batch` の項目で指定する単体のオプション。`--batch` と同時に指定すると、どちらが効くか曖昧になる。
const UPDATE_ITEM_OPTIONS = [
  "id",
  "track",
  "domain",
  "title",
  "description",
  "priority",
  "difficulty",
  "owner",
  "due",
  "startOn",
  "conclusion",
  "blockReason",
  "autopilot",
  "approvalRef",
  "targetPath",
  "targetRulebook",
  "approach",
  "target",
  "input",
  "source",
  "from",
  "dependsOn",
  "commitType",
  "commitScope",
  "readOnly",
  "topic",
  "section",
  "sectionFile",
  "append",
  "appendFile",
  "workRow",
  "workAdd",
  "workTitle",
  "workOwner",
  "workStatus",
  "workMemo",
];

// オプションの説明は、コマンドを動かす前（登録の時点）に決まる。設定が無い・読めないときも登録は
// 止めず、既定の言語にする。設定の誤りは、設定を読む各コマンドが知らせる。
function helpLocale(): OutputLocale {
  try {
    return getOutputLocale(loadConfig().config);
  } catch {
    return DEFAULT_OUTPUT_LOCALE;
  }
}

export function registerUpdateCommand(
  reg: Command,
  dependencies: RegisterCommandDependencies,
): void {
  const {
    addProjectOption,
    addRegisterCommitOptions,
    applyItemUpdate,
    assertRegisterItemCommitTargetsClean,
    loadItemForUpdate,
    planRetopic,
    printCommandError,
    registerEventActor,
    registerTopicPattern,
    retopicPjrItem,
    runRegisterMutation,
    ticketTopicFromFilename,
  } = dependencies;

  const t = registerTranslator(helpLocale());

  // --- update ---
  const updateCmd = reg.command("update").description("Update fields of a register item");
  addProjectOption(updateCmd);
  updateCmd.option(
    "--batch <file>",
    "YAML file listing several items (items: [{id, ...}]); updates them in one register write and one commit",
  );
  updateCmd.option("--id <id>", "Item ID (PJR-XXXX; required without --batch)");
  updateCmd.option("--track <track>", "Replace the track governed by an epic");
  updateCmd.option(
    "--domain <domain>",
    "Replace epic domains (repeatable; - removes)",
    collectTarget,
  );
  updateCmd.option("--title <title>", "Update title");
  updateCmd.option("--description <text>", "Update description");
  updateCmd.option("--priority <priority>", `Update priority: ${VALID_PRIORITIES.join(" | ")}`);
  updateCmd.option(
    "--difficulty <difficulty>",
    `Update difficulty: ${VALID_DIFFICULTIES.join(" | ")}; use - to remove`,
  );
  updateCmd.option("--owner <owner>", "Update owner or role");
  updateCmd.option("--due <date>", "Update due date (YYYY-MM-DD, -, or _TODO_)");
  updateCmd.option("--start-on <date>", "Update planned epic start date (YYYY-MM-DD; - removes)");
  updateCmd.option("--conclusion <text>", "Update conclusion or use - to remove it");
  updateCmd.option("--block-reason <text>", "Update the waiting reason or use - to remove it");
  updateCmd.option(
    "--autopilot <approval>",
    "Night orchestrator approval: approved, or - to revoke",
  );
  updateCmd.option(
    "--approval-ref <project:PJR-XXXX>",
    "Approved execution plan behind --autopilot approved (<coordinated_by.project>:PJR-XXXX); required with --by coordinator-orchestrator, checked before writing and recorded in the event",
  );
  updateCmd.option("--target-path <path>", "Replace deliverable path; use - to remove");
  updateCmd.option(
    "--target-rulebook <doc-id>",
    "Replace deliverable rulebook id; use - to remove",
  );
  updateCmd.option(
    "--approach <approach>",
    `Update execution approach (${APPROACHES.join(" | ")}; use - to remove)`,
  );
  updateCmd.option(
    "--target <target>",
    "Replace target document ids (repeatable; authoring exemplars after the first target are deprecated, use --source; use - to remove)",
    collectTarget,
  );
  updateCmd.option(
    "--input <text>",
    "Replace ticket premises (repeatable; use - to remove)",
    collectTarget,
  );
  updateCmd.option(
    "--source <ref>",
    "Replace read-only *-authoring exemplars (repeatable; use - to remove)",
    collectTarget,
  );
  updateCmd.option(
    "--from <item-id>",
    "Replace source register item IDs (repeatable; use - to remove)",
    collectTarget,
  );
  updateCmd.option(
    "--depends-on <item-id>",
    "Replace predecessor IDs (repeatable; use - to remove)",
    collectTarget,
  );
  updateCmd.option(
    "--commit-type <type>",
    `Update Conventional Commits type (${VALID_COMMIT_TYPES.join(" | ")}; use - to remove)`,
  );
  updateCmd.option("--commit-scope <scope>", "Update Conventional Commits scope; use - to remove");
  updateCmd.option(
    "--read-only",
    "Investigation only: the run changes nothing but the ticket and its run records",
  );
  updateCmd.option("--no-read-only", "Remove the read-only declaration");
  updateCmd.option(
    "--topic <topic>",
    "Update the topic slug in the ticket filename and document ID",
  );
  updateCmd.option("--section <name>", t("option.section"), collectTarget);
  updateCmd.option(
    "--section-file <path>",
    "Path to a markdown file containing the new body of the paired --section (repeatable)",
    collectTarget,
  );
  updateCmd.option(
    "--append <text>",
    "Text appended to the end of the paired --section body without removing it (repeatable; cannot be combined with --section-file)",
    collectTarget,
  );
  updateCmd.option(
    "--append-file <path>",
    "Markdown file appended to the end of the paired --section body (repeatable; cannot be combined with --section-file)",
    collectTarget,
  );
  updateCmd.option("--work-row <no>", t("option.workRow"));
  updateCmd.option("--work-add <title>", t("option.workAdd"));
  updateCmd.option("--work-title <text>", t("option.workTitle"));
  updateCmd.option("--work-owner <owner>", t("option.workOwner"));
  updateCmd.option("--work-status <state>", t("option.workStatus"));
  updateCmd.option("--work-memo <text>", t("option.workMemo"));
  updateCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  updateCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  updateCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(updateCmd);
  const buildUpdateMutation =
    (opts: OptionValues, callerDirectory: string): RegisterMutation =>
    (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, opts.id);
      const item = view.item;

      const hasUpdates = [
        "track",
        "domain",
        "title",
        "description",
        "priority",
        "difficulty",
        "owner",
        "due",
        "startOn",
        "conclusion",
        "blockReason",
        "autopilot",
        "approach",
        "target",
        "source",
        "input",
        "targetPath",
        "targetRulebook",
        "from",
        "dependsOn",
        "commitType",
        "commitScope",
        "readOnly",
        "topic",
        "section",
        "sectionFile",
        "sectionContents",
        "append",
        "appendFile",
        "appendContents",
        "workRow",
        "workAdd",
        "workTitle",
        "workOwner",
        "workStatus",
        "workMemo",
        "workEdit",
      ].some((key) => opts[key] !== undefined);
      // 予約名の許す操作の判定用。autopilot だけを変える update かどうか（変更前の早い段で拒否する）。
      const autopilotOnly = isAutopilotOnlyUpdate(opts);
      const updateOperation = { command: "update", itemType: item.type, autopilotOnly };
      const actor = registerEventActor(opts, updateOperation);
      // 承認つきの autopilot（PJR-4H83）。参照の形と組み合わせを確かめ、相手の側の検査を記帳の前に行う。
      const approvalRef =
        typeof opts.approvalRef === "string" ? opts.approvalRef.trim() : undefined;
      if (approvalRef !== undefined) {
        if (opts.autopilot !== "approved" || !autopilotOnly) {
          throw new Error(
            "--approval-ref can only be used with --autopilot approved (plus --by, --reason and commit options)",
          );
        }
        parseApprovalRef(approvalRef);
      }
      if (actor === COORDINATOR_REGISTER_ACTOR && opts.autopilot === "approved" && !approvalRef) {
        throw new Error(
          `--by ${COORDINATOR_REGISTER_ACTOR} requires --approval-ref <project>:PJR-XXXX ` +
            `(an approved execution plan) to set --autopilot approved`,
        );
      }
      if (approvalRef) {
        const rootDir = specdojoRootDir();
        const { config, configPath } = loadConfig(rootDir);
        if (!config) throw new Error(`register commands require ${configPath}`);
        const errors = checkAutopilotApproval({
          rootDir,
          config,
          projectId: paths.projectId,
          item,
          approvalRef,
          blockReason: registerDependencyBlockReason(paths, item),
        });
        if (errors.length > 0) {
          throw new Error(
            `Refused --autopilot approved for ${item.id} with --approval-ref ${approvalRef}:\n` +
              errors.map((message) => `  - ${message}`).join("\n"),
          );
        }
      }
      if (!hasUpdates) {
        throw new Error(
          "At least one field option must be specified (--track, --domain, --title, --description, --priority, --difficulty, --owner, --due, --start-on, --conclusion, --block-reason, --autopilot, --approach, --target, --source, --input, --from, --depends-on, --commit-type, --commit-scope, --read-only, --no-read-only, --topic, --section, --section-file, --append, --append-file, --work-row, --work-add)",
        );
      }

      if (
        opts.priority !== undefined &&
        !(VALID_PRIORITIES as readonly string[]).includes(opts.priority)
      ) {
        throw new Error(
          `Invalid priority: "${opts.priority}". Must be one of: ${VALID_PRIORITIES.join(", ")}`,
        );
      }
      if (
        opts.difficulty !== undefined &&
        opts.difficulty !== "-" &&
        !(VALID_DIFFICULTIES as readonly string[]).includes(opts.difficulty)
      ) {
        throw new Error(
          `Invalid difficulty: "${opts.difficulty}". Must be one of: ${VALID_DIFFICULTIES.join(", ")}, -`,
        );
      }
      if (opts.due !== undefined && !/^(\d{4}-\d{2}-\d{2}|-|_TODO_)$/.test(opts.due)) {
        throw new Error(`Invalid due: "${opts.due}". Must be YYYY-MM-DD, -, or _TODO_`);
      }
      if (
        opts.commitType !== undefined &&
        opts.commitType !== "-" &&
        !(VALID_COMMIT_TYPES as readonly string[]).includes(opts.commitType)
      ) {
        throw new Error(
          `Invalid commit type: "${opts.commitType}". Must be one of: ${VALID_COMMIT_TYPES.join(", ")}, -`,
        );
      }
      const commitScope = opts.commitScope?.trim();
      if (commitScope !== undefined && commitScope !== "-" && !COMMIT_SCOPE_RE.test(commitScope)) {
        throw new Error(
          `Invalid commit scope: "${commitScope}". Must match ${COMMIT_SCOPE_RE}, or -`,
        );
      }
      const topic = opts.topic?.trim();
      if (topic !== undefined && !registerTopicPattern.test(topic)) {
        throw new Error(
          `Invalid topic: "${topic}". Must use lowercase letters, numbers, and single hyphens`,
        );
      }
      // 組の数の不一致・空の値・同じ章の重複は、ファイルを読む前（記帳の前）に止める。
      // `--append` / `--append-file` を使うとき、`--section` は追記先の章を指す（差し替えの組にしない）。
      const hasAppendOption = opts.append !== undefined || opts.appendFile !== undefined;
      const appendUpdates: { name: string; content: string }[] = [];
      if (hasAppendOption) {
        if (opts.sectionFile !== undefined) {
          throw new Error("--section-file cannot be combined with --append or --append-file");
        }
        if (opts.append !== undefined && opts.appendFile !== undefined) {
          throw new Error("--append and --append-file cannot be specified together");
        }
        const names: string[] = opts.section ?? [];
        const values: string[] = opts.append ?? opts.appendFile;
        if (names.length !== values.length) {
          throw new Error(
            `--section and --append/--append-file must be specified together in pairs (got ${names.length} --section and ${values.length} values)`,
          );
        }
        names.forEach((rawName, index) => {
          const name = rawName.trim();
          const value = values[index] ?? "";
          if (name === "") throw new Error("Section name must not be empty");
          if (opts.append !== undefined) {
            validateSectionBody(value, "--append");
            appendUpdates.push({ name, content: value });
          } else {
            appendUpdates.push({ name, content: validateSectionFile(value, callerDirectory) });
          }
        });
      }
      appendUpdates.push(...((opts.appendContents as RegisterBatchSection[] | undefined) ?? []));
      const workEdit: WorkEdit | undefined =
        (opts.workEdit as WorkEdit | undefined) ?? workEditFromOptions(opts);
      if (workEdit) validateWorkEdit(workEdit);
      const ticketEdits: TicketEdits | undefined =
        workEdit || appendUpdates.length > 0
          ? {
              ...(workEdit ? { work: workEdit } : {}),
              ...(appendUpdates.length > 0 ? { appends: appendUpdates } : {}),
            }
          : undefined;
      const sectionPairs = hasAppendOption
        ? []
        : pairSectionOptions(opts.section, opts.sectionFile);
      const seenSectionNames = new Set<string>();
      for (const pair of sectionPairs) {
        if (seenSectionNames.has(pair.name)) {
          throw new Error(`--section "${pair.name}" must not be specified more than once`);
        }
        seenSectionNames.add(pair.name);
      }
      const sectionUpdates = [
        ...sectionPairs.map((pair) => ({
          name: pair.name,
          content: validateSectionFile(pair.file, callerDirectory),
        })),
        ...((opts.sectionContents as RegisterBatchSection[] | undefined) ?? []),
      ];
      const sectionAction =
        sectionUpdates.length === 0
          ? undefined
          : sectionUpdates.length === 1
            ? `section "${sectionUpdates[0]?.name}" updated`
            : `sections ${sectionUpdates.map((section) => `"${section.name}"`).join(", ")} updated`;
      const ticketAction = [
        sectionAction,
        workEdit ? "work table updated" : undefined,
        appendUpdates.length > 0
          ? `appended to ${appendUpdates.map((append) => `"${append.name}"`).join(", ")}`
          : undefined,
      ]
        .filter((part): part is string => part !== undefined)
        .join("; ");
      const blockReason = opts.blockReason?.trim();
      if (blockReason !== undefined && blockReason === "") {
        throw new Error("Block reason must not be empty; use - to remove it");
      }
      if (blockReason !== undefined && blockReason !== "-" && item.status !== "waiting") {
        throw new Error(
          `Cannot set block reason for ${item.id}: status is "${item.status}" (expected "waiting"). Use - to remove it.`,
        );
      }
      const blockReasonUpdates: RegisterItemFieldUpdates | undefined =
        blockReason === undefined
          ? undefined
          : {
              block_reason:
                blockReason === "-"
                  ? REMOVE_REGISTER_ITEM_FIELD
                  : inlineCodeAnglePlaceholders(blockReason),
            };
      if (opts.autopilot !== undefined && !["approved", "-"].includes(opts.autopilot)) {
        throw new Error('Invalid autopilot approval. Use "approved" or "-".');
      }
      if (opts.autopilot === "approved" && item.type !== "todo" && item.type !== "issue") {
        throw new Error(
          `Cannot approve ${item.id} for night autopilot: type is "${item.type}" (expected todo or issue).`,
        );
      }
      const autopilotUpdates: RegisterItemFieldUpdates | undefined =
        opts.autopilot === undefined
          ? undefined
          : {
              autopilot:
                opts.autopilot === "-" ? REMOVE_REGISTER_ITEM_FIELD : ("approved" as const),
            };
      const nextTargetPath =
        opts.targetPath === undefined
          ? item.targetPath
          : opts.targetPath.trim() === "-"
            ? undefined
            : opts.targetPath.trim();
      const nextTargetRulebook =
        opts.targetRulebook === undefined
          ? item.targetRulebook
          : opts.targetRulebook.trim() === "-"
            ? undefined
            : opts.targetRulebook.trim();
      const nextApproach =
        opts.approach === undefined
          ? item.approach
          : opts.approach.trim() === "-"
            ? undefined
            : opts.approach.trim();
      const authoring = isAuthoringApproach(nextApproach);
      const providedTargets =
        opts.target === undefined ? undefined : normalizedTargets(opts.target);
      const providedLegacySources = authoring ? (providedTargets ?? []).slice(1) : [];
      if (providedLegacySources.length > 0) warnLegacyAuthoringSources("update");
      const nextTargets =
        opts.target === undefined
          ? authoring
            ? item.targets?.slice(0, 1)
            : item.targets
          : authoring
            ? providedTargets?.slice(0, 1)
            : providedTargets;
      const existingSources = [
        ...(isAuthoringApproach(item.approach) ? (item.targets ?? []).slice(1) : []),
        ...(item.sources ?? []),
      ];
      const explicitSources =
        opts.source === undefined ? undefined : normalizedSources(opts.source, true);
      const nextSources = authoring
        ? opts.source !== undefined
          ? [...new Set([...providedLegacySources, ...(explicitSources ?? [])])]
          : providedLegacySources.length > 0
            ? [...new Set(providedLegacySources)]
            : [...new Set(existingSources)]
        : opts.source !== undefined
          ? explicitSources
          : item.sources;
      const normalizedNextSources = nextSources && nextSources.length > 0 ? nextSources : undefined;
      const nextDependsOn =
        opts.dependsOn === undefined ? item.dependsOn : normalizeDependsOn(opts.dependsOn);
      validateRegisterDependencies(paths, { ...item, dependsOn: nextDependsOn });
      const nextDerivedFrom =
        opts.from === undefined
          ? item.derivedFrom
          : normalizeDerivedFrom(opts.from, { allowRemove: true });
      validateDerivedFrom({
        projectId: paths.projectId,
        itemId: item.id,
        derivedFrom: nextDerivedFrom,
      });
      if (
        opts.approach !== undefined ||
        opts.target !== undefined ||
        opts.source !== undefined ||
        opts.targetPath !== undefined ||
        opts.targetRulebook !== undefined
      ) {
        validateRegisterApproachTargetsForProject({
          projectId: paths.projectId,
          ...(nextTargetPath !== undefined ? { targetPath: nextTargetPath } : {}),
          ...(nextTargetRulebook !== undefined ? { targetRulebook: nextTargetRulebook } : {}),
          ...(nextApproach !== undefined ? { approach: nextApproach } : {}),
          ...(nextTargets !== undefined ? { targets: nextTargets } : {}),
          ...(normalizedNextSources !== undefined ? { sources: normalizedNextSources } : {}),
          validateTargetsWithoutApproach: opts.target !== undefined || opts.source !== undefined,
        });
      }
      const nextReadOnly: boolean = opts.readOnly ?? item.readOnly ?? false;
      if (
        nextReadOnly &&
        (opts.readOnly !== undefined || opts.approach !== undefined || opts.target !== undefined)
      ) {
        assertReadOnlyWithoutTargets({ approach: nextApproach, targets: nextTargets });
      }
      const shouldUpdateTargets =
        opts.target !== undefined ||
        (authoring && opts.source !== undefined && (item.targets?.length ?? 0) > 1);
      const shouldUpdateSources =
        opts.source !== undefined || (authoring && providedLegacySources.length > 0);
      const approachTargetUpdates: RegisterItemFieldUpdates = {
        ...(opts.startOn !== undefined
          ? { start_on: opts.startOn === "-" ? REMOVE_REGISTER_ITEM_FIELD : opts.startOn }
          : {}),
        ...(opts.dependsOn !== undefined
          ? { depends_on: nextDependsOn ?? REMOVE_REGISTER_ITEM_FIELD }
          : {}),
        ...(opts.targetPath !== undefined
          ? { target_path: nextTargetPath ?? REMOVE_REGISTER_ITEM_FIELD }
          : {}),
        ...(opts.targetRulebook !== undefined
          ? { target_rulebook: nextTargetRulebook ?? REMOVE_REGISTER_ITEM_FIELD }
          : {}),
        ...(opts.difficulty !== undefined
          ? {
              difficulty: opts.difficulty === "-" ? REMOVE_REGISTER_ITEM_FIELD : opts.difficulty,
            }
          : {}),
        ...(opts.approach !== undefined
          ? {
              approach: nextApproach === undefined ? REMOVE_REGISTER_ITEM_FIELD : nextApproach,
            }
          : {}),
        ...(shouldUpdateTargets
          ? {
              targets: nextTargets ?? REMOVE_REGISTER_ITEM_FIELD,
            }
          : {}),
        ...(shouldUpdateSources
          ? {
              sources: normalizedNextSources ?? REMOVE_REGISTER_ITEM_FIELD,
            }
          : {}),
        ...(opts.from !== undefined
          ? {
              derived_from: nextDerivedFrom ?? REMOVE_REGISTER_ITEM_FIELD,
            }
          : {}),
        ...(opts.commitType !== undefined
          ? {
              commit_type: opts.commitType === "-" ? REMOVE_REGISTER_ITEM_FIELD : opts.commitType,
            }
          : {}),
        ...(commitScope !== undefined
          ? {
              commit_scope: commitScope === "-" ? REMOVE_REGISTER_ITEM_FIELD : commitScope,
            }
          : {}),
        ...(opts.readOnly !== undefined
          ? { read_only: nextReadOnly ? (true as const) : REMOVE_REGISTER_ITEM_FIELD }
          : {}),
      };

      const track = opts.track === undefined ? item.track : opts.track.trim();
      validateRegisterStartOn(item.type, opts.startOn, true);
      validateRegisterTrack(paths.projectId, item.type, track, item.id);
      const domains = opts.domain?.map((value: string) => value.trim());
      const removeDomains = domains?.length === 1 && domains[0] === "-";
      if (domains !== undefined) {
        validateRegisterDomains(item.type, removeDomains ? [] : domains);
        approachTargetUpdates.domains = removeDomains ? REMOVE_REGISTER_ITEM_FIELD : domains;
      }
      const inputs = normalizeRegisterInput(opts.input, true);
      const updated: PjrItem = {
        ...item,
        ...(opts.startOn !== undefined
          ? { startOn: opts.startOn === "-" ? undefined : opts.startOn }
          : {}),
        ...(domains !== undefined ? { domains: removeDomains ? undefined : domains } : {}),
        ...(inputs !== undefined ? { inputs } : {}),
        ...(track !== undefined ? { track } : {}),
        ...(opts.title !== undefined ? { title: opts.title } : {}),
        ...(opts.description !== undefined ? { description: opts.description } : {}),
        ...(opts.priority !== undefined ? { priority: opts.priority } : {}),
        ...(opts.difficulty !== undefined && opts.difficulty !== "-"
          ? { difficulty: opts.difficulty }
          : {}),
        ...(opts.owner !== undefined ? { owner: opts.owner } : {}),
        ...(opts.due !== undefined ? { due: opts.due } : {}),
        ...(opts.conclusion !== undefined ? { conclusion: opts.conclusion } : {}),
        ...(opts.commitType !== undefined && opts.commitType !== "-"
          ? { commitType: opts.commitType }
          : {}),
        ...(commitScope !== undefined && commitScope !== "-" ? { commitScope } : {}),
      };
      if (opts.difficulty === "-") delete updated.difficulty;
      if (opts.commitType === "-") delete updated.commitType;
      if (commitScope === "-") delete updated.commitScope;
      if (nextReadOnly) updated.readOnly = true;
      else delete updated.readOnly;
      if (opts.autopilot !== undefined) {
        if (opts.autopilot === "-") delete updated.autopilot;
        else updated.autopilot = "approved";
      }
      if (opts.targetPath !== undefined) {
        if (nextTargetPath === undefined) delete updated.targetPath;
        else updated.targetPath = nextTargetPath;
      }
      if (opts.targetRulebook !== undefined) {
        if (nextTargetRulebook === undefined) delete updated.targetRulebook;
        else updated.targetRulebook = nextTargetRulebook;
      }
      if (opts.approach !== undefined) {
        if (nextApproach === undefined) delete updated.approach;
        else updated.approach = nextApproach as Approach;
      }
      if (shouldUpdateTargets) {
        if (nextTargets === undefined) delete updated.targets;
        else updated.targets = nextTargets;
      }
      if (shouldUpdateSources) {
        if (normalizedNextSources === undefined) delete updated.sources;
        else updated.sources = normalizedNextSources;
      }
      if (opts.from !== undefined) {
        if (nextDerivedFrom === undefined) delete updated.derivedFrom;
        else updated.derivedFrom = nextDerivedFrom;
      }
      if (opts.dependsOn !== undefined) {
        if (nextDependsOn === undefined) delete updated.dependsOn;
        else updated.dependsOn = nextDependsOn;
      }
      const currentTopic = view.ticketFilename
        ? ticketTopicFromFilename(opts.id, view.ticketFilename)
        : undefined;
      if (topic !== undefined && topic !== currentTopic) {
        if (ticketEdits) {
          throw new Error(
            "--topic cannot be combined with --work-row, --work-add, --append or --append-file; run them as separate updates",
          );
        }
        assertReadableTopic(
          {
            settingsRoot: specdojoRootDir(callerDirectory),
            ticketRoot: specdojoRootDir(),
            registerPath: paths.projectRegisterPath,
            id: item.id,
          },
          topic,
        );
        const retopicPlan = planRetopic(paths, opts.id, topic);
        context.assertCommitTargetsClean([
          retopicPlan.ticketRename.from,
          ...retopicPlan.writes.map((write) => write.path),
          registerEventFilePath(paths.projectRegisterPath, item.id),
        ]);
        retopicPjrItem({
          paths,
          id: opts.id,
          topic,
          updated,
          ...(inputs !== undefined ? { inputs } : {}),
          dryRun: opts.dryRun,
          ...(blockReasonUpdates ||
          autopilotUpdates ||
          Object.keys(approachTargetUpdates).length > 0
            ? {
                fieldUpdates: {
                  ...blockReasonUpdates,
                  ...autopilotUpdates,
                  ...approachTargetUpdates,
                },
              }
            : {}),
          ...(opts.title !== undefined ? { title: opts.title } : {}),
          ...(opts.description !== undefined ? { description: opts.description } : {}),
          ...(sectionUpdates.length > 0 ? { sections: sectionUpdates } : {}),
          actor: registerEventActor(opts, updateOperation),
          reason: opts.reason?.trim() || "",
        });
        return { id: item.id, title: updated.title };
      }
      assertRegisterItemCommitTargetsClean(context, view);
      applyItemUpdate({
        paths,
        view,
        updated,
        ...(inputs !== undefined ? { inputs } : {}),
        dryRun: opts.dryRun,
        action: ticketAction || "fields updated",
        ...(opts.title !== undefined ? { title: opts.title } : {}),
        ...(opts.description !== undefined ? { description: opts.description } : {}),
        ...(sectionUpdates.length > 0 ? { sections: sectionUpdates } : {}),
        ...(ticketEdits ? { ticketEdits } : {}),
        ...(blockReasonUpdates || autopilotUpdates || Object.keys(approachTargetUpdates).length > 0
          ? {
              fieldUpdates: {
                ...blockReasonUpdates,
                ...autopilotUpdates,
                ...approachTargetUpdates,
              },
            }
          : {}),
        eventAction: "update",
        eventActor: actor,
        eventReason: opts.reason?.trim() || ticketAction || "fields updated",
        ...(approvalRef ? { approvalRef } : {}),
      });
      return { id: item.id, title: updated.title };
    };

  updateCmd.action(async (opts, command: Command) => {
    // 同期や別 project の記帳は作業場所を移してから mutate を呼ぶ。利用者が渡したファイルは移る前の cwd から読む。
    const callerDirectory = process.cwd();
    if (opts.batch !== undefined) {
      try {
        assertBatchOnly(command, UPDATE_ITEM_OPTIONS, "update");
      } catch (error) {
        printCommandError(error);
        return;
      }
      await runBatch(dependencies, "update", opts, callerDirectory, buildUpdateMutation);
      return;
    }
    if (opts.id === undefined) {
      printCommandError(new Error("required option '--id <id>' not specified (or use --batch)"));
      return;
    }
    // 別のリポジトリの project への統括の付与は、相手の CLI に委ねる（PJR-4H83）。
    try {
      if (delegateExternalRegisterUpdate(opts)) return;
    } catch (error) {
      printCommandError(error);
      return;
    }
    await runRegisterMutation("update", opts, buildUpdateMutation(opts, callerDirectory));
  });
}

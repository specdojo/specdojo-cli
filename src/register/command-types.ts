import type { Command } from "commander";
import type { ReadDeny } from "../shared/agent-read-deny.js";
import type { Approach } from "../shared/agent-types.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { RegisterEventAction } from "./events.js";
import type { PjrItem, RegisterDifficulty, RegisterItemFieldUpdates } from "./item.js";

export type RegisterPaths = {
  projectId: string;
  projectRegisterPath: string;
  executionPath?: string;
  pjrIndexPath: string;
  generatedPath: string;
  controlsGeneratedPath: string;
  registerDateTimeZone: string;
  /** 一覧・派生ビューと画面の文の言語（`output_locale`、既定は日本語）。 */
  locale?: OutputLocale;
};

export type RegisterItemView = {
  id: string;
  item: PjrItem;
  ticketPath?: string;
  ticketFilename?: string;
  source: "ticket" | "index";
};

export type RegisterAddFields = {
  type: string;
  track?: string;
  domains?: string[];
  title: string;
  description: string;
  inputs?: string[];
  priority: string;
  difficulty?: RegisterDifficulty;
  status: string;
  owner: string;
  registeredAt: string;
  startOn?: string;
  due: string;
  completedAt: string;
  conclusion: string;
  approach?: Approach;
  targets?: string[];
  sources?: string[];
  targetPath?: string;
  targetRulebook?: string;
  derivedFrom?: string[];
  dependsOn?: string[];
  commitType?: string;
  commitScope?: string;
  readOnly?: true;
};

export type BuildScope = "register" | "controls" | "all";
export type ViewFile = { path: string; content: string };

export type RenumberPlan = {
  writes: { path: string; content: string }[];
  ticketRename?: { from: string; to: string };
};

export type RetopicPlan = {
  writes: { path: string; content: string }[];
  ticketRename: { from: string; to: string };
  fromTopic: string;
  fromDocId: string;
  toDocId: string;
};

export type RegisterMutationOptions = {
  project?: string;
  by?: string;
  dryRun?: boolean;
  commit?: boolean;
  // `-m` は git と同じく繰り返せる。各値を段落として空行でつなぐ。
  message?: string[];
};

export type RegisterMutationResult = {
  id: string;
  title: string;
  /** 状態の遷移の中身。記帳の commit の題名と本文に使う（PJR-797D）。 */
  transition?: { from: string; to: string; reason?: string };
  /** update で変えた章と欄の名前。記帳の commit の題名に使う。 */
  changed?: readonly string[];
};

export type RegisterMutationContext = {
  paths: RegisterPaths;
  assertCommitTargetsClean: (targets: readonly string[]) => void;
};

export type ApplyItemUpdateOptions = {
  paths: RegisterPaths;
  view: RegisterItemView;
  updated: PjrItem;
  dryRun: boolean;
  action?: string;
  title?: string;
  description?: string;
  inputs?: string[];
  fieldUpdates?: RegisterItemFieldUpdates;
  eventAction: RegisterEventAction;
  eventActor: string;
  eventReason: string;
};

export type RegisterCommandDependencies = {
  registerTopicPattern: RegExp;
  validBuildScopes: readonly BuildScope[];
  atomicWriteFile: (path: string, content: string) => void;
  addProjectOption: (cmd: Command) => Command;
  addRegisterCommitOptions: (cmd: Command) => Command;
  resolveRegisterPaths: (opts: { project?: string }) => RegisterPaths;
  printCommandError: (error: unknown) => void;
  generateDerivedViewFiles: (paths: RegisterPaths, scope: BuildScope) => ViewFile[];
  writeDerivedViews: (paths: RegisterPaths, scope: BuildScope) => ViewFile[];
  // 配列を渡すと、同じ種類の複数の記帳を 1 回の commit と push にまとめる。
  runRegisterMutation: (
    command: string,
    opts: RegisterMutationOptions,
    mutations:
      | ((context: RegisterMutationContext) => RegisterMutationResult)
      | readonly ((context: RegisterMutationContext) => RegisterMutationResult)[],
  ) => Promise<void>;
  registerEventActor: (
    opts: { by?: string; project?: string },
    operation?: { command: string; itemType?: string; autopilotOnly?: boolean },
  ) => string;
  loadRegisterItems: (paths: RegisterPaths) => RegisterItemView[];
  loadItemForUpdate: (
    paths: RegisterPaths,
    id: string,
    guard?: "require-active" | "require-terminal",
  ) => RegisterItemView;
  assertRegisterItemCommitTargetsClean: (
    context: RegisterMutationContext,
    view: RegisterItemView,
  ) => void;
  assertTerminalOperationAllowed: (item: PjrItem, command: "close" | "reject" | "defer") => void;
  applyItemUpdate: (opts: ApplyItemUpdateOptions) => string[];
  updateTicketStatusForItem: (opts: {
    paths: RegisterPaths;
    item: PjrItem;
    targetStatus: "draft" | "ready" | "deprecated";
    dryRun: boolean;
  }) => void;
  parseRegisterTimestampOption: (
    value: string | undefined,
    label: string,
    placeholder: string,
  ) => string | undefined;
  slugify: (text: string) => string;
  derivedTopicNeedsWarning: (title: string, topic: string) => boolean;
  printDerivedTopicWarning: (topic: string) => void;
  planRegisterItem: (opts: {
    existingIds: Iterable<string>;
    explicitId?: string;
    fields: RegisterAddFields;
    topic: string;
    findReadDeny?: (ticketFilename: string) => ReadDeny | undefined;
    nextCandidate?: () => string;
    maxAttempts?: number;
  }) => { assignedId: string; ticketFilename: string; readDeny?: ReadDeny };
  buildRegisterItemContent: (opts: {
    projectId: string;
    displayId: string;
    topic: string;
    fields: RegisterAddFields;
    templatePath: string;
  }) => string;
  ticketTopicFromFilename: (id: string, filename: string) => string | undefined;
  planRetopic: (paths: RegisterPaths, id: string, topic: string) => RetopicPlan;
  retopicPjrItem: (opts: {
    paths: RegisterPaths;
    id: string;
    topic: string;
    updated: PjrItem;
    fieldUpdates?: RegisterItemFieldUpdates;
    dryRun: boolean;
    title?: string;
    description?: string;
    inputs?: string[];
    sections?: readonly { name: string; content: string }[];
    actor?: string;
    reason?: string;
  }) => string[];
  parseHistoryIds: (values: string[] | undefined) => string[] | undefined;
  repoRelativePathspec: (repoRoot: string, target: string) => string;
  planRenumber: (paths: RegisterPaths, fromId: string, toId: string) => RenumberPlan;
  renumberPjrItem: (opts: {
    paths: RegisterPaths;
    fromId: string;
    toId: string;
    dryRun: boolean;
    actor?: string;
    reason?: string;
  }) => void;
};

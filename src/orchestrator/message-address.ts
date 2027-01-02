// 統括と個別の伝言の宛先（PJR-8WQ9）。送り主と宛先は名乗らせず、統括の `coordinator.manages` と個別の
// `coordinated_by.project` の両方がそろうときだけ決める。個別のラベルは project ID とリポジトリの両方で
// 引き、同じ ID の別のリポジトリを取り違えない。設計は PJR-EYM2 の「宛先の決め方」。
import { resolveCoordinatorLocation, type CoordinatorLocation } from "../coordinator/approval.js";
import { resolveManagedProjects, type ManagedProject } from "../coordinator/collect.js";
import { parseRegisterItemRef } from "../register/derivation.js";
import { realRepositoryRoot, sameRepository } from "../register/external-project.js";
import { areCoordinatorMessagesEnabled } from "../shared/coordinator-config.js";
import {
  loadConfig,
  requireExternalProjectRoot,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { COORDINATOR_PARTICIPANT, messageInboxDirectory } from "./message-inbox.js";

export type MessageAddressErrorCode =
  /** `coordinator` も `coordinated_by` も無い project。伝言を使わない。 */
  | "not-declared"
  /** 統括の `coordinator.messages.enabled` が true でない。 */
  | "disabled"
  /** 相手のリポジトリか設定が読めない（別のコンテナや機械など）。 */
  | "unreachable"
  /** `manages` と `coordinated_by` の片方しか無いか、別の project を指している。 */
  | "not-mutual"
  /** 宣言から役割や宛先を 1 つに決められない。 */
  | "ambiguous"
  | "recipient-required"
  | "recipient-not-allowed";

export class MessageAddressError extends Error {
  constructor(
    readonly code: MessageAddressErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MessageAddressError";
  }
}

/** 伝言の仕組みから見た自分。 */
export type MessageSelf = {
  role: "coordinator" | "managed";
  /** 伝言の `from`・`to` と `seen` に使う値。統括は `coordinator`、個別は `manages` のラベル。 */
  label: string;
  coordinator: CoordinatorLocation;
  /** 個別だけが持つ、`coordinated_by.project` に書いた値。 */
  coordinatedBy?: string;
  /** 統括のリポジトリにある受信箱。 */
  inbox: string;
};

/** 相手の側の失敗（パスが無い、設定が読めない）を `unreachable` にして投げ直す。 */
function reach<T>(what: string, run: () => T): T {
  try {
    return run();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new MessageAddressError("unreachable", `Cannot reach ${what}: ${reason}`);
  }
}

function managedProjects(coordinator: CoordinatorLocation): ManagedProject[] {
  const managed = resolveManagedProjects(
    coordinator.repoRoot,
    coordinator.config,
    coordinator.projectId,
  );
  if (managed.some(({ label }) => label === COORDINATOR_PARTICIPANT)) {
    throw new MessageAddressError(
      "ambiguous",
      `coordinator.manages of ${coordinator.projectId} lists "${COORDINATOR_PARTICIPANT}", which ` +
        `names the coordinator itself in messages; use another alias`,
    );
  }
  return managed;
}

function requireEnabled(coordinator: CoordinatorLocation): void {
  const declaration = coordinator.config.projects[coordinator.projectId]?.coordinator;
  if (!areCoordinatorMessagesEnabled(declaration)) {
    throw new MessageAddressError(
      "disabled",
      `Messages are off: projects.${coordinator.projectId}.coordinator.messages.enabled is not true`,
    );
  }
}

/** 統括であり管理される側でもある project は、どちらとして送るのかを決められないため断る。 */
function requireSingleRole(config: SpecDojoConfig, projectId: string): void {
  const project = config.projects[projectId];
  if (project?.coordinator && project.coordinated_by) {
    throw new MessageAddressError(
      "ambiguous",
      `Project ${projectId} declares both coordinator and coordinated_by; ` +
        `messages need exactly one of them`,
    );
  }
}

/**
 * 自分（`projectId`）の役割・ラベル・受信箱を宣言から決める。`projectId` は、ほかのコマンドと同じ順
 * （`--project`・環境変数・ブランチ・設定）で呼ぶ側が決めたもの。決められなければ理由つきで投げる。
 */
export function resolveMessageSelf(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
): MessageSelf {
  const project = config.projects[projectId];
  if (!project?.coordinator && !project?.coordinated_by) {
    throw new MessageAddressError(
      "not-declared",
      `Project ${projectId} has no coordinator or coordinated_by declaration; ` +
        `it has nobody to exchange messages with`,
    );
  }
  requireSingleRole(config, projectId);

  if (project.coordinator) {
    const coordinator = { repoRoot: rootDir, config, projectId };
    requireEnabled(coordinator);
    managedProjects(coordinator);
    return {
      role: "coordinator",
      label: COORDINATOR_PARTICIPANT,
      coordinator,
      inbox: messageInboxDirectory(rootDir, projectId),
    };
  }

  const coordinatedBy = project.coordinated_by!.project;
  const coordinator = reach(`the coordinator of ${projectId} ("${coordinatedBy}")`, () =>
    resolveCoordinatorLocation(rootDir, config, coordinatedBy),
  );
  if (!coordinator.config.projects[coordinator.projectId]?.coordinator) {
    throw new MessageAddressError(
      "not-mutual",
      `Project ${coordinator.projectId} in ${coordinator.repoRoot} has no coordinator declaration`,
    );
  }
  requireEnabled(coordinator);
  requireSingleRole(coordinator.config, coordinator.projectId);
  const repository = realRepositoryRoot(rootDir);
  const entry = managedProjects(coordinator).find(
    (candidate) => candidate.projectId === projectId && candidate.repositoryKey === repository,
  );
  if (!entry) {
    throw new MessageAddressError(
      "not-mutual",
      `The coordinator ${coordinator.projectId} does not manage project ${projectId} in this ` +
        `repository; add it to coordinator.manages`,
    );
  }
  return {
    role: "managed",
    label: entry.label,
    coordinator,
    coordinatedBy,
    inbox: reach(`the repository of the coordinator ${coordinator.projectId}`, () =>
      messageInboxDirectory(coordinator.repoRoot, coordinator.projectId),
    ),
  };
}

/** 管理する project のリポジトリと設定を引く。 */
function managedProjectLocation(
  coordinator: CoordinatorLocation,
  target: ManagedProject,
): CoordinatorLocation {
  if (target.kind === "local") return { ...coordinator, projectId: target.projectId };
  return reach(`project ${target.label}`, () => {
    const external = coordinator.config.external_projects![target.label];
    const repoRoot = requireExternalProjectRoot(coordinator.repoRoot, target.label, external);
    const loaded = loadConfig(repoRoot);
    if (!loaded.config) throw new Error(`${loaded.configPath} does not exist`);
    return { repoRoot, config: loaded.config, projectId: target.projectId };
  });
}

/**
 * 統括から見た名前（統括の project ID か `manages` のラベル、伝言の `coordinator`）が指す project の
 * 置き場。宣言に無い名前は undefined。
 */
export function participantLocation(
  self: MessageSelf,
  name: string,
): CoordinatorLocation | undefined {
  const { coordinator } = self;
  if (name === COORDINATOR_PARTICIPANT || name === coordinator.projectId) return coordinator;
  const target = managedProjects(coordinator).find(({ label }) => label === name);
  return target && managedProjectLocation(coordinator, target);
}

/**
 * 項目の ID（`PJR-XXXX` か `<project>:PJR-XXXX`）を、統括から見た `<project>:PJR-XXXX` にそろえる。
 * 書いた側で呼び名が違っても、同じ項目を同じ値で比べられるようにする。項目の ID でなければ undefined。
 */
export function canonicalItemRef(self: MessageSelf, value: string): string | undefined {
  const parsed = parseRegisterItemRef(value.trim(), "");
  if (!parsed) return undefined;
  const { projectId: prefix, itemId } = parsed;
  const { coordinator } = self;
  const managed = managedProjects(coordinator);
  const own = managed.find(({ label }) => label === self.label);
  let project: string | undefined;
  if (prefix === "") project = own?.label ?? coordinator.projectId;
  else if (own && (prefix === own.projectId || prefix === own.label)) project = own.label;
  else if (own && prefix === self.coordinatedBy) project = coordinator.projectId;
  // 別のリポジトリの個別が書いたほかの project の名前は、統括の側で別の project を指しうるため断る。
  else if (!own || own.kind === "local") {
    project = [coordinator.projectId, ...managed.map(({ label }) => label)].find(
      (name) => name === prefix,
    );
  }
  if (project === undefined) {
    throw new MessageAddressError(
      "not-declared",
      `"${value}" names a project that is not part of this exchange; use PJR-XXXX for your own ` +
        `project, or <project>:PJR-XXXX for ${own ? "the coordinator" : "a managed project"}`,
    );
  }
  return `${project}:${itemId}`;
}

/** 管理する project の側も、この統括を `coordinated_by` で指しているかを確かめる。 */
function requireCoordinatedBy(coordinator: CoordinatorLocation, target: ManagedProject): void {
  const { repoRoot, config } = managedProjectLocation(coordinator, target);
  const coordinatedBy = config.projects[target.projectId]?.coordinated_by?.project;
  if (!coordinatedBy) {
    throw new MessageAddressError(
      "not-mutual",
      `Project ${target.label} has no coordinated_by declaration; it does not receive messages`,
    );
  }
  requireSingleRole(config, target.projectId);
  const pointed = reach(`the coordinator that ${target.label} declares`, () =>
    resolveCoordinatorLocation(repoRoot, config, coordinatedBy),
  );
  if (
    pointed.projectId !== coordinator.projectId ||
    !sameRepository(pointed.repoRoot, coordinator.repoRoot)
  ) {
    throw new MessageAddressError(
      "not-mutual",
      `coordinated_by.project of ${target.label} points to another coordinator ("${coordinatedBy}")`,
    );
  }
}

/**
 * 宛先を伝言の `to` の値に決める。統括は `manages` のラベルを必ず指定する。個別が送れるのは統括だけで、
 * 省けば統括になり、指定するなら `coordinator` か自分の `coordinated_by.project` の値に限る。
 */
export function resolveMessageRecipient(self: MessageSelf, to?: string): string {
  const requested = to?.trim();
  if (self.role === "managed") {
    if (!requested || requested === COORDINATOR_PARTICIPANT || requested === self.coordinatedBy) {
      return COORDINATOR_PARTICIPANT;
    }
    throw new MessageAddressError(
      "recipient-not-allowed",
      `Project ${self.label} can send messages only to its coordinator, not to "${requested}"`,
    );
  }
  const managed = managedProjects(self.coordinator);
  const labels = managed.map(({ label }) => label).join(", ");
  if (!requested) {
    throw new MessageAddressError(
      "recipient-required",
      `The coordinator must name the recipient (one of: ${labels})`,
    );
  }
  const target = managed.find(({ label }) => label === requested);
  if (!target) {
    throw new MessageAddressError(
      "recipient-not-allowed",
      `"${requested}" is not in coordinator.manages (one of: ${labels})`,
    );
  }
  requireCoordinatedBy(self.coordinator, target);
  return target.label;
}

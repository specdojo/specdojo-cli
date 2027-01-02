// `specdojo orchestrator brief`（PJR-EW25、決定は PJR-EVNR の 1-A・2-A・4-A）。
//
// 設定・ブランチ・登録簿・handoff・受信箱・移行のお知らせ・配った写し・手元の設定を読み、
// プロジェクトの段階（0〜3）と注意、勧める次の一手を返す。読むだけで、ファイル・ブランチ・
// `register changes` のカーソルを変えない。設定が読めないときも止まらず、段階 0 と誤りの注意を返す。
// 伝言（PJR-9X1J）は、統括が `coordinator.messages.enabled` を true にした project だけで件数を出す。
// 判定（decideBrief）は集めた事実（BriefFacts）だけから決め、単体テストで確かめる。

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateRepositoryNoticesWithConfig, defaultNoticeSource } from "../notice/command.js";
import { pendingNotices } from "../notice/notice.js";
import { resolveProjectIntegrationBranch } from "../register/cross-project.js";
import { collectRegisterInboxEntries } from "../register/inbox.js";
import { openRegisterRefs, refExists } from "../register/ref-snapshot.js";
import { loadRegisterItems, resolveRegisterPaths } from "../register/register.js";
import { missingExecSettings, prepareExecSettingsCommand } from "../shared/exec-settings-files.js";
import { gitProbe, gitResult } from "../shared/git.js";
import { readLocalUserNickname } from "../shared/local-config.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import {
  configHasMemberRoster,
  configRosterNicknames,
  getProjectRegisterPath,
  loadConfig,
  readConfigUnvalidated,
  selectConfigProjectId,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import { distributedFilesStatus } from "../update/distributed-status.js";
import {
  collectSetupFacts,
  documentRoots,
  firstCommitCommand,
  setupStepAction,
  setupStepLabel,
  type BriefSetupFacts,
} from "./brief-setup.js";
import { MessageAddressError, resolveMessageSelf } from "./message-address.js";
import { readInbox } from "./message-inbox.js";
import { countMessages, type MessageCounts } from "./message-rules.js";

export const BRIEF_FORMAT_VERSION = 1;

const STABLE_BRANCH = "main";
/** `config init` が、そのまま統合ブランチとして設定に書くブランチ。 */
const SHARED_INTEGRATION_BRANCH = "develop";

export const BRIEF_STAGES = [
  { number: 0, key: "unconfigured", label: "not configured" },
  { number: 1, key: "no-branch", label: "integration branch missing" },
  { number: 2, key: "empty-register", label: "register is empty" },
  { number: 3, key: "operating", label: "operating" },
] as const;

export type BriefStage = (typeof BRIEF_STAGES)[number];
export type BriefStageKey = BriefStage["key"];

/** 注意の種類。この順に並べ、段階 3 では先頭の注意を次の一手にする。 */
export const BRIEF_CAUTION_KINDS = [
  "config-error",
  "missing-nickname",
  "project-setup",
  "open-handoff",
  "messages",
  "inbox",
  "notice",
  "review",
  "waiting",
  "distributed-files",
  "missing-repo",
  "missing-exec-settings",
] as const;

export type BriefCautionKind = (typeof BRIEF_CAUTION_KINDS)[number];

export type BriefItemRef = { id: string; title: string };

export type BriefCaution = {
  kind: BriefCautionKind;
  message: string;
  command: string;
  count?: number;
  items?: BriefItemRef[];
};

export type BriefNext = {
  /** 段階を進める一手か（stage）、注意から選んだ一手か（caution）。 */
  source: "stage" | "caution";
  kind?: BriefCautionKind;
  message: string;
  command: string;
};

export type BriefReport = {
  version: typeof BRIEF_FORMAT_VERSION;
  project: string | null;
  stage: { number: BriefStage["number"]; key: BriefStageKey; label: string };
  /** 統括との伝言の件数。伝言を使う project だけが持ち、0 件でも出す。 */
  messages?: { unread: number; awaiting_reply: number; expired: number };
  cautions: BriefCaution[];
  next: BriefNext;
};

/** 決めてある `sync` の設定と、手元で分かるリモート・専用ブランチの有無。 */
export type BriefSyncFacts =
  | { enabled: false }
  | {
      enabled: true;
      remote: string;
      remoteExists: boolean;
      /** 登録簿の専用ブランチ。最初の起票の記帳先になる。 */
      branch: string;
      branchExists: boolean;
    };

/** 段階と注意の判定に使う事実。collectBriefFacts が集め、decideBrief が判定する。 */
export type BriefFacts = {
  configFound: boolean;
  configError?: string;
  projectIds: string[];
  /** 対象の project（`--project`・`SPECDOJO_PROJECT`・ブランチ・`current_project`・先頭の順）。 */
  projectId?: string;
  /** `--project` などで指定したが設定に無い project。 */
  unknownProject?: string;
  /** 今のブランチ。最初の commit の前でも分かる。Git の外と、ブランチに居ないときは undefined。 */
  currentBranch?: string;
  integrationBranch?: string;
  branchExists?: boolean;
  /** 今のブランチに commit が 1 つも無いか（`git init` の直後）。ブランチはまだ作れない。 */
  noCommit?: boolean;
  /** 作業ツリーにある project の文書の置き場。`main` への最初の commit から除く。 */
  documentRoots?: string[];
  /**
   * 統合ブランチを分ける起点。今の commit がローカルの `main` に含まれるときだけ `main`。
   * `main` が無いときと、今の commit が `main` に無いときは undefined で、今の commit から分ける
   * （`main` に無い設定を置いていかないため）。
   */
  branchStartPoint?: string;
  /** `project_register_path` を設定しているか。 */
  registerConfigured?: boolean;
  /** 登録簿の一覧ファイル（`generated/pjr-index.md`）のリポジトリ相対パス。 */
  registerIndexPath?: string;
  /** 登録簿のディレクトリがあるか（`register scaffold` 済みか）。 */
  registerScaffolded?: boolean;
  /**
   * 手元の項目の数。手元に 1 件も無く `sync` が有効なときは、まだ取り込んでいない専用ブランチの
   * 項目の数（PJR-Q29S）。
   */
  registerItemCount?: number;
  registerError?: string;
  /**
   * `sync` を使うかの決定。`sync.enabled` が設定に無い（まだ決めていない）ときは undefined。
   * 登録簿が空のときだけ集める。項目のある project には `sync` の案内を出さない（PJR-KP46）。
   */
  sync?: BriefSyncFacts;
  /** 登録済みのリモートがあるか。`sync` をまだ決めていないときだけ集める。 */
  hasRemote?: boolean;
  /** 統括を宣言した設定で、用意の終わっていない project。統括に関わらない project では undefined。 */
  setup?: BriefSetupFacts;
  openHandoffs: BriefItemRef[];
  /** 伝言を使わない project では undefined。 */
  messages?: MessageCounts;
  /** 伝言の受信箱を読めなかった理由。 */
  messagesError?: string;
  inboxCount: number;
  notices: Array<{ id: string; title: string }>;
  distributedFiles?: {
    count: number;
    unchanged: number;
    edited: number;
    /** 足りない、新しく配るファイル。省いたときは 0。 */
    added?: number;
    unknown: number;
  };
  review: BriefItemRef[];
  waiting: BriefItemRef[];
  missingRepos: Array<{ name: string; path: string }>;
  missingExecSettings: string[];
  nickname?: string;
};

export function emptyBriefFacts(): BriefFacts {
  return {
    configFound: false,
    projectIds: [],
    openHandoffs: [],
    inboxCount: 0,
    notices: [],
    review: [],
    waiting: [],
    missingRepos: [],
    missingExecSettings: [],
  };
}

function stageOf(key: BriefStageKey): BriefReport["stage"] {
  const stage = BRIEF_STAGES.find((candidate) => candidate.key === key)!;
  return { number: stage.number, key: stage.key, label: stage.label };
}

function projectArg(facts: BriefFacts): string {
  return facts.projectId ?? "<project-id>";
}

function actorArg(facts: BriefFacts): string {
  return facts.nickname ?? "<nickname>";
}

function itemList(items: readonly BriefItemRef[]): string {
  return items.map((item) => item.id).join(", ");
}

function messageCountsText(counts: MessageCounts): string {
  return `${counts.unread} unread, ${counts.awaitingReply} awaiting your reply, ${counts.expired} expired without an answer`;
}

/** 段階を上から順に判定し、最初に当たるものを返す。 */
export function decideBriefStage(facts: BriefFacts): BriefStageKey {
  if (
    !facts.configFound ||
    facts.configError !== undefined ||
    facts.projectIds.length === 0 ||
    facts.unknownProject !== undefined ||
    facts.projectId === undefined
  ) {
    return "unconfigured";
  }
  if (!facts.branchExists) return "no-branch";
  if (!facts.registerConfigured || !facts.registerItemCount) return "empty-register";
  return "operating";
}

/** 段階とは別に並べる注意。BRIEF_CAUTION_KINDS の順に返す。 */
export function briefCautions(facts: BriefFacts): BriefCaution[] {
  const project = projectArg(facts);
  const cautions: BriefCaution[] = [];
  if (facts.configError !== undefined) {
    cautions.push({
      kind: "config-error",
      message: `cannot load .specdojo/specdojo.config.json: ${facts.configError}`,
      command: "npx specdojo doctor",
    });
  }
  if (facts.nickname === undefined) {
    cautions.push({
      kind: "missing-nickname",
      message:
        "the local config has no user.nickname; ask who is using this checkout (a roster member, or a newcomer to guide through joining)",
      command: "npx specdojo config set-user --nickname <nickname>",
    });
  }
  const setup = facts.setup;
  if (setup && setup.remaining.length > 0) {
    const items = setup.remaining.map((remaining) => ({
      id: remaining.projectId,
      title: setupStepLabel(remaining),
    }));
    const list = items.map((item) => `${item.id} (${item.title})`).join(", ");
    const { message, command } = setupStepAction(setup.remaining[0]!);
    cautions.push({
      kind: "project-setup",
      message: `${items.length} of ${setup.total} declared project(s) still need preparation: ${list}; next, ${message}`,
      command,
      count: items.length,
      items,
    });
  }
  if (facts.openHandoffs.length > 0) {
    const first = facts.openHandoffs[0]!;
    cautions.push({
      kind: "open-handoff",
      message: `${facts.openHandoffs.length} open handoff(s) to read and close: ${itemList(facts.openHandoffs)}`,
      command: `npx specdojo register close --project ${project} --id ${first.id} --by ${actorArg(facts)}`,
      count: facts.openHandoffs.length,
      items: facts.openHandoffs,
    });
  }
  if (facts.messagesError !== undefined) {
    cautions.push({
      kind: "messages",
      message: `cannot read the orchestrator message inbox: ${facts.messagesError}`,
      command: `npx specdojo orchestrator message list --project ${project}`,
    });
  } else if (facts.messages && Object.values(facts.messages).some((count) => count > 0)) {
    cautions.push({
      kind: "messages",
      message: `orchestrator messages: ${messageCountsText(facts.messages)}; a message is not an approval`,
      command: `npx specdojo orchestrator message ${facts.messages.unread > 0 ? "read" : "list"} --project ${project}`,
    });
  }
  if (facts.inboxCount > 0) {
    cautions.push({
      kind: "inbox",
      message: `${facts.inboxCount} item(s) from other projects are not triaged yet (generated/pjr-inbox.md)`,
      command: `npx specdojo register build --project ${project}`,
      count: facts.inboxCount,
    });
  }
  for (const notice of facts.notices) {
    cautions.push({
      kind: "notice",
      message: `migration notice ${notice.id}: ${notice.title}`,
      command: `npx specdojo notice apply --project ${project} --dry-run`,
    });
  }
  if (facts.review.length > 0) {
    const indexPath = facts.registerIndexPath ?? "generated/pjr-index.md";
    cautions.push({
      kind: "review",
      message: `${facts.review.length} item(s) in review: ${itemList(facts.review)}`,
      command: indexPath,
      count: facts.review.length,
      items: facts.review,
    });
  }
  if (facts.waiting.length > 0) {
    cautions.push({
      kind: "waiting",
      message: `${facts.waiting.length} item(s) waiting: ${itemList(facts.waiting)}`,
      command: `npx specdojo register build --project ${project}`,
      count: facts.waiting.length,
      items: facts.waiting,
    });
  }
  const files = facts.distributedFiles;
  if (files && files.count > 0) {
    cautions.push({
      kind: "distributed-files",
      message: `${files.count} distributed file(s) differ from the installed specdojo or are missing (${files.unchanged} unchanged since distributed, ${files.edited} edited locally, ${files.added ?? 0} new and not yet added, ${files.unknown} of unknown origin)`,
      command:
        files.unchanged > 0 || (files.added ?? 0) > 0
          ? "npx specdojo update --files-only --apply-unmodified"
          : "npx specdojo update --files-only",
      count: files.count,
    });
  }
  for (const repo of facts.missingRepos) {
    cautions.push({
      kind: "missing-repo",
      message: `product repository ${repo.name} is missing at ${repo.path}`,
      command: `npx specdojo config show --project ${project}`,
    });
  }
  if (facts.missingExecSettings.length > 0) {
    cautions.push({
      kind: "missing-exec-settings",
      message: `agent execution settings are missing: ${facts.missingExecSettings.join(", ")}`,
      command: prepareExecSettingsCommand(project),
      count: facts.missingExecSettings.length,
    });
  }
  return cautions;
}

/** 最初の起票の前に要る `sync` の準備。手元だけと決めたか、準備が済んでいれば undefined。 */
function syncNext(facts: BriefFacts): BriefNext | undefined {
  const project = projectArg(facts);
  const { sync } = facts;
  if (!sync) {
    return {
      source: "stage",
      message:
        "before filing the first item, decide with the user whether to prepare a remote repository and enable sync; " +
        `the standard is a private remote (public for a published project) and projects.${project}.sync set to { "enabled": true }; ` +
        'set { "enabled": false } when the user wants to work only locally or cannot prepare a remote now',
      command: facts.hasRemote
        ? `npx specdojo config show --project ${project}`
        : "git remote add origin <url>",
    };
  }
  if (!sync.enabled) return undefined;
  if (!sync.remoteExists) {
    return {
      source: "stage",
      message: `sync is enabled but the remote ${sync.remote} is not registered; have the user create the remote repository, then register it`,
      command: `git remote add ${sync.remote} <url>`,
    };
  }
  if (!sync.branchExists) {
    const integration = facts.integrationBranch ?? `project/${project}/develop`;
    return {
      source: "stage",
      message: `sync is enabled but ${sync.branch} is neither local nor remote-tracking; once ${sync.remote} has main and ${integration} with the sync setting, create the sync branches`,
      command: `npx specdojo register branch-push --project ${project}`,
    };
  }
  return undefined;
}

function stageNext(stage: BriefStageKey, facts: BriefFacts): BriefNext | undefined {
  const project = projectArg(facts);
  // 統括を宣言した設定では、起票より先に、残っている用意を 1 つずつ進める。
  const setup = facts.setup?.remaining[0];
  if (setup && (stage === "no-branch" || stage === "empty-register")) {
    return { source: "stage", ...setupStepAction(setup) };
  }
  switch (stage) {
    case "unconfigured":
      if (facts.configError !== undefined) {
        return {
          source: "stage",
          message: "fix the config error shown by doctor",
          command: "npx specdojo doctor",
        };
      }
      if (!facts.configFound) {
        return {
          source: "stage",
          message: "ask for the project ID and name, then create the config and the project",
          command: "npx specdojo init --project <project-id> --name <name>",
        };
      }
      if (facts.unknownProject !== undefined) {
        return {
          source: "stage",
          message: `project ${facts.unknownProject} is not in the config; choose a declared project`,
          command: "npx specdojo project list",
        };
      }
      // `develop` は統合ブランチを兼ねるため文書まで作り、ほかでは `main` に置く設定だけを足す。
      return facts.currentBranch === SHARED_INTEGRATION_BRANCH
        ? {
            source: "stage",
            message:
              "the config has no project; ask for the project ID and name, then create the first project",
            command: "npx specdojo config init --project <project-id> --name <name>",
          }
        : {
            source: "stage",
            message:
              "the config has no project; ask for the project ID and name, then add the first project to the config (project documents are created later, on the integration branch)",
            command: "npx specdojo project add --project <project-id> --name <name>",
          };
    case "no-branch": {
      const branch = facts.integrationBranch ?? `project/${project}/develop`;
      if (facts.noCommit) {
        const excluded =
          facts.currentBranch === STABLE_BRANCH && branch !== STABLE_BRANCH
            ? (facts.documentRoots ?? [])
            : [];
        return {
          source: "stage",
          message: `the current branch has no commit yet; have the user review the files and make the first commit (the orchestrator does not commit on main), because the integration branch ${branch} needs a commit to start from${excluded.length > 0 ? "; project documents are left out and committed on the integration branch later" : ""}`,
          command: firstCommitCommand(excluded),
        };
      }
      // 作るだけでは今のブランチ（`main` など）に記帳が入るため、切り替えまで案内する。
      const start = facts.branchStartPoint;
      return {
        source: "stage",
        message: `create the integration branch ${branch} from ${start ?? "the current commit"} and switch to it`,
        command: `git switch -c ${branch}${start ? ` ${start}` : ""}`,
      };
    }
    case "empty-register":
      if (!facts.registerConfigured) {
        return {
          source: "stage",
          message: `set project_register_path for ${project} in the config, then create the register`,
          command: `npx specdojo register scaffold --project ${project}`,
        };
      }
      if (!facts.registerScaffolded) {
        return {
          source: "stage",
          message: "create the register and its views",
          command: `npx specdojo register scaffold --project ${project}`,
        };
      }
      // 専用ブランチは統合ブランチから分けるため、登録簿を作った後に sync の準備を案内する。
      return (
        syncNext(facts) ?? {
          source: "stage",
          message: "ask what to work on first and file it as the first register item",
          command: `npx specdojo register add --project ${project} --type todo --title <title> --by ${actorArg(facts)}`,
        }
      );
    case "operating":
      return undefined;
  }
}

/** 段階・注意・次の一手をまとめる。 */
export function decideBrief(facts: BriefFacts): BriefReport {
  const stage = decideBriefStage(facts);
  const cautions = briefCautions(facts);
  const first = cautions[0];
  const next: BriefNext =
    stageNext(stage, facts) ??
    (first
      ? { source: "caution", kind: first.kind, message: first.message, command: first.command }
      : {
          source: "stage",
          message: "no cautions; read what changed in the register and pick the next item",
          command: `npx specdojo register changes --project ${projectArg(facts)}`,
        });
  return {
    version: BRIEF_FORMAT_VERSION,
    project: facts.projectId ?? null,
    stage: stageOf(stage),
    ...(facts.messages
      ? {
          messages: {
            unread: facts.messages.unread,
            awaiting_reply: facts.messages.awaitingReply,
            expired: facts.messages.expired,
          },
        }
      : {}),
    cautions,
    next,
  };
}

export function formatBriefText(report: BriefReport): string {
  const lines = [
    `project: ${report.project ?? "-"}`,
    `stage: ${report.stage.number} ${report.stage.key} (${report.stage.label})`,
  ];
  if (report.messages) {
    const { unread, awaiting_reply: awaitingReply, expired } = report.messages;
    lines.push(`messages: ${messageCountsText({ unread, awaitingReply, expired })}`);
  }
  if (report.cautions.length === 0) {
    lines.push("cautions: none");
  } else {
    lines.push("cautions:");
    for (const caution of report.cautions) {
      lines.push(`  [${caution.kind}] ${caution.message}`, `    -> ${caution.command}`);
    }
  }
  lines.push(`next: ${report.next.message}`, `  -> ${report.next.command}`);
  return `${lines.join("\n")}\n`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function selectBriefProject(
  config: SpecDojoConfig,
  requested: string | undefined,
  rootDir: string,
): { projectId?: string; unknownProject?: string } {
  const wanted = selectConfigProjectId(config, requested, rootDir);
  if (!wanted) return {};
  return Object.hasOwn(config.projects, wanted)
    ? { projectId: wanted }
    : { unknownProject: wanted };
}

function branchExists(rootDir: string, branch: string): boolean {
  const result = gitResult(rootDir, [
    "for-each-ref",
    "--format=%(refname)",
    `refs/heads/${branch}`,
    `refs/remotes/*/${branch}`,
  ]);
  if (result.status !== 0 || result.error) return false;
  const stdout = typeof result.stdout === "string" ? result.stdout : String(result.stdout ?? "");
  return stdout
    .split(/\r?\n/u)
    .some((ref) => ref === `refs/heads/${branch}` || /^refs\/remotes\/[^/]+\//u.test(ref));
}

/** 登録済みのリモートの名前。通信はしない。 */
function remoteNames(rootDir: string): string[] {
  const result = gitResult(rootDir, ["remote"]);
  if (result.status !== 0 || result.error) return [];
  return String(result.stdout ?? "")
    .split(/\r?\n/u)
    .filter(Boolean);
}

/** `sync` の決定と、手元で分かる準備の状態を集める。 */
function collectSyncFacts(
  rootDir: string,
  projectId: string,
  project: SpecDojoProjectConfig,
): Pick<BriefFacts, "sync" | "hasRemote"> {
  const target = registerSyncBranchName(projectId, project);
  if (target) {
    return {
      sync: {
        enabled: true,
        ...target,
        remoteExists: remoteNames(rootDir).includes(target.remote),
        branchExists: branchExists(rootDir, target.branch),
      },
    };
  }
  if (project.sync?.enabled === false) return { sync: { enabled: false } };
  return { hasRemote: remoteNames(rootDir).length > 0 };
}

/**
 * 登録簿の専用ブランチ（ローカルとリモート追跡）にある項目の数。`sync` が無効なら 0。通信はせず、
 * 個票の中身も読まない。無い・読めない ref は数えない。
 */
function syncBranchItemCount(
  rootDir: string,
  projectId: string,
  project: SpecDojoProjectConfig,
  registerPath: string,
): number {
  const target = registerSyncBranchName(projectId, project);
  if (!target) return 0;
  const ids = new Set<string>();
  for (const ref of [
    `refs/heads/${target.branch}`,
    `refs/remotes/${target.remote}/${target.branch}`,
  ]) {
    try {
      if (!refExists(rootDir, ref)) continue;
      for (const id of openRegisterRefs(rootDir, [ref], registerPath).ids) ids.add(id);
    } catch {
      // 読めない ref は無いものとして、手元ともう一方の ref の項目で判定する。
    }
  }
  return ids.size;
}

function hasNoCommit(rootDir: string): boolean {
  // Git のリポジトリでない場所（128）は区別し、HEAD が commit を指さないとき（1）だけを当てる。
  return gitProbe(rootDir, ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 1;
}

/**
 * 今の commit が手元の `branch` に含まれるか。含まれないとき（`develop` で `init` の結果を commit
 * した場合など）に `branch` から分けると、今の commit にある設定が無いブランチへ切り替わる（PJR-TNS0）。
 */
function headIsInLocalBranch(rootDir: string, branch: string): boolean {
  const ref = `refs/heads/${branch}`;
  return (
    gitProbe(rootDir, ["show-ref", "--verify", "--quiet", ref]).status === 0 &&
    gitProbe(rootDir, ["merge-base", "--is-ancestor", "HEAD", ref]).status === 0
  );
}

/**
 * 伝言の件数。受信箱を見た時刻は残さない。宛先の宣言から伝言を使えないと分かる project（宣言が無い、
 * 設定が切れている、統括のリポジトリが見えないなど）には伝言が届かないため、何も出さない。
 */
function collectMessageFacts(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
): Pick<BriefFacts, "messages" | "messagesError"> {
  try {
    const { inbox, label } = resolveMessageSelf(rootDir, config, projectId);
    return { messages: countMessages(readInbox(inbox), label, new Date()) };
  } catch (error) {
    return error instanceof MessageAddressError ? {} : { messagesError: errorMessage(error) };
  }
}

function toItemRef(view: { id: string; item: { title: string } }): BriefItemRef {
  return { id: view.id, title: view.item.title };
}

/** 段階と注意の判定に要る事実を集める。読むだけで、何も書かない。 */
export async function collectBriefFacts(
  opts: { project?: string; rootDir?: string } = {},
): Promise<BriefFacts> {
  const rootDir = opts.rootDir ?? specdojoRootDir();
  const facts = emptyBriefFacts();
  facts.nickname = readLocalUserNickname(rootDir);

  let config: SpecDojoConfig | null = null;
  try {
    config = loadConfig(rootDir).config;
  } catch (error) {
    facts.configError = errorMessage(error);
    config = readConfigUnvalidated(rootDir);
  }
  facts.configFound = existsSync(resolve(rootDir, ".specdojo", "specdojo.config.json"));
  if (config) {
    const head = gitProbe(rootDir, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
    if (head.status === 0) facts.currentBranch = head.stdout;
    facts.projectIds = Object.keys(config.projects);
    Object.assign(facts, selectBriefProject(config, opts.project, rootDir));
    if (
      facts.nickname !== undefined &&
      configHasMemberRoster(rootDir, config) &&
      !configRosterNicknames(rootDir, config).has(facts.nickname)
    ) {
      facts.nickname = undefined;
    }
  }

  try {
    const { evaluations } = evaluateRepositoryNoticesWithConfig(
      rootDir,
      defaultNoticeSource(),
      facts.projectId,
    );
    facts.notices = pendingNotices(evaluations)
      .filter((evaluation) => !facts.projectId || evaluation.projectId === facts.projectId)
      .map(({ notice }) => ({ id: notice.id, title: notice.title }));
  } catch {
    // お知らせを評価できないときは注意に出さず、ほかの判定を続ける。
  }

  try {
    const status = await distributedFilesStatus(rootDir, specdojoPackageRootDir());
    facts.distributedFiles = {
      count: status.candidates.length,
      unchanged: status.unchanged,
      edited: status.edited,
      added: status.added,
      unknown: status.unknown,
    };
  } catch {
    // 配った写しを比べられないときは注意に出さない。
  }

  if (!config || facts.configError !== undefined || !facts.projectId) return facts;
  const projectId = facts.projectId;
  const project = config.projects[projectId]!;

  facts.integrationBranch = resolveProjectIntegrationBranch(projectId, project);
  facts.branchExists = branchExists(rootDir, facts.integrationBranch);
  if (!facts.branchExists) {
    facts.noCommit = hasNoCommit(rootDir);
    if (facts.noCommit) facts.documentRoots = documentRoots(rootDir, config);
    if (!facts.noCommit && headIsInLocalBranch(rootDir, STABLE_BRANCH)) {
      facts.branchStartPoint = STABLE_BRANCH;
    }
  }
  facts.setup = collectSetupFacts(rootDir, config, projectId);
  Object.assign(facts, collectMessageFacts(rootDir, config, projectId));

  for (const repo of project.repos ?? []) {
    if (!existsSync(resolve(rootDir, repo.path))) {
      facts.missingRepos.push({ name: repo.name, path: repo.path });
    }
  }
  facts.missingExecSettings = missingExecSettings(rootDir, config, projectId);

  const registerPath = getProjectRegisterPath(project);
  facts.registerConfigured = registerPath !== undefined;
  if (!registerPath) return facts;
  facts.registerIndexPath = `${registerPath.replaceAll("\\", "/").replace(/\/+$/u, "")}/generated/pjr-index.md`;
  try {
    const paths = resolveRegisterPaths({ project: projectId });
    facts.registerScaffolded = existsSync(paths.projectRegisterPath);
    const items = loadRegisterItems(paths);
    facts.registerItemCount = items.length;
    facts.openHandoffs = items
      .filter((view) => view.item.type === "handoff" && view.item.status === "open")
      .map(toItemRef);
    facts.review = items.filter((view) => view.item.status === "review").map(toItemRef);
    facts.waiting = items.filter((view) => view.item.status === "waiting").map(toItemRef);
    facts.inboxCount = collectRegisterInboxEntries(paths, items).length;
  } catch (error) {
    facts.registerError = errorMessage(error);
    facts.registerItemCount = 0;
  }
  if (facts.registerItemCount === 0) {
    facts.registerItemCount = syncBranchItemCount(rootDir, projectId, project, registerPath);
  }
  if (facts.registerItemCount === 0) {
    Object.assign(facts, collectSyncFacts(rootDir, projectId, project));
  }
  return facts;
}

export type OrchestratorBriefOptions = { project?: string; format?: string };

export async function runOrchestratorBrief(opts: OrchestratorBriefOptions): Promise<string> {
  const format = opts.format ?? "text";
  if (format !== "text" && format !== "json") {
    throw new Error(`--format must be text or json: ${format}`);
  }
  const report = decideBrief(await collectBriefFacts({ project: opts.project }));
  return format === "json" ? `${JSON.stringify(report, null, 2)}\n` : formatBriefText(report);
}

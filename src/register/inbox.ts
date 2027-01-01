// project 間の受信箱（PJR-H9JD）。よその project から来た open の項目のうち、受け手がまだ
// 仕分けていないものを集め、`register build` の派生ビューと `orchestrator inbox-triage` に渡す。
//
// - よそから来た: add event の `origin_project` が受け手と違う project を指す項目と、
//   `origin_repository` が付いた項目（受け手と同じ ID の、別のリポジトリの project から来た）。
//   `register add --project <別の project>` が起票した側を自動で残す。古い起票は記録を持たないため、
//   `derived_from` が別の project の項目（`<project>:PJR-XXXX`）を指す項目も含める。
// - 仕分け済み: event に `triage` が 1 件でもある項目。`register triage` だけが書く。
import { basename } from "node:path";
import { isRepositoryName } from "../shared/repository-name.js";
import {
  loadConfig,
  readConfigUnvalidated,
  resolveExternalProjectRoot,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import {
  registerFileExists as existsSync,
  readRegisterFile as readFileSync,
} from "./file-reader.js";
import type { RegisterItemView, RegisterPaths } from "./command-types.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  registerOriginRepositoryName,
  type RegisterEventV1,
} from "./events.js";
import { setRegisterInput } from "./input.js";
import { VALID_PRIORITIES, type PjrItem } from "./item.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { registerTranslator } from "./messages/index.js";

export const REGISTER_INBOX_VIEW = "pjr-inbox.md";
export const REGISTER_INBOX_TEMPLATE = "pjr-inbox-template.md";

const FOREIGN_ITEM_REF_RE = /^([a-z0-9][a-z0-9-]*):(PJR-[0-9A-Z]{4})$/;

export type RegisterInboxEntry = {
  view: RegisterItemView;
  origins: string[];
};

export function readRegisterItemEvents(paths: RegisterPaths, id: string): RegisterEventV1[] {
  const eventPath = registerEventFilePath(paths.projectRegisterPath, id);
  if (!existsSync(eventPath)) return [];
  return readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath);
}

/**
 * 別のリポジトリの起票元（`origin_repository` のある起票）の表示名を返す。受け手の
 * `external_projects` にそのリポジトリの project を指す別名があれば別名を、無ければ
 * `<project>@<repository>` を返す。別名にそろえると、`derived_from` の `<別名>:PJR-XXXX` と同じ
 * 起票元が 1 つにまとまる。
 */
export type RegisterOriginLabel = (projectId: string, repository: string) => string;

export const defaultRegisterOriginLabel: RegisterOriginLabel = (projectId, repository) =>
  `${projectId}@${repository}`;

/**
 * 受け手の `external_projects` から、起票元のリポジトリと project を別名へ引く表示名を作る。
 * フォルダの名前に加えて、相手の設定の `repository_name` でも引く。同じ名前が両方にあるときは、
 * 今までの記録の表示を変えないよう、フォルダの名前を優先する。
 */
export function registerOriginLabelFromConfig(
  rootDir: string,
  config: Pick<SpecDojoConfig, "external_projects"> | null,
): RegisterOriginLabel {
  const aliases = new Map<string, string>();
  const addAlias = (projectId: string, repository: string, alias: string): void => {
    const key = `${projectId}\n${repository}`;
    if (!aliases.has(key)) aliases.set(key, alias);
  };
  const externals = Object.entries(config?.external_projects ?? {}).map(([alias, project]) => ({
    alias,
    projectId: project.project_id,
    root: resolveExternalProjectRoot(rootDir, project),
  }));
  for (const { alias, projectId, root } of externals) {
    addAlias(projectId, registerOriginRepositoryName(basename(root)), alias);
  }
  for (const { alias, projectId, root } of externals) {
    // 相手の設定が無い・読めないときも、フォルダの名前だけで引いて続ける。
    const declared = readConfigUnvalidated(root)?.repository_name;
    if (isRepositoryName(declared)) addAlias(projectId, declared, alias);
  }
  return (projectId, repository) =>
    aliases.get(`${projectId}\n${repository}`) ?? defaultRegisterOriginLabel(projectId, repository);
}

/**
 * 項目の起票元のうち、受け手と違う project を古い順・重複なしで返す。add event に
 * `origin_repository` があれば、受け手と同じ ID の project でも別のリポジトリから来た起票元とする
 * （PJR-ERGC）。`origin_repository` の無い今までの記録は project ID だけで判定する。
 */
export function registerItemOriginProjects(
  item: Pick<PjrItem, "derivedFrom">,
  events: readonly RegisterEventV1[],
  receivingProjectId: string,
  originLabel: RegisterOriginLabel = defaultRegisterOriginLabel,
): string[] {
  const origins: string[] = [];
  const push = (origin: string | undefined): void => {
    if (origin && origin !== receivingProjectId && !origins.includes(origin)) {
      origins.push(origin);
    }
  };
  const add = events.find((event) => event.action === "add");
  push(
    add?.origin_project && add.origin_repository
      ? originLabel(add.origin_project, add.origin_repository)
      : add?.origin_project,
  );
  for (const ref of item.derivedFrom ?? []) push(FOREIGN_ITEM_REF_RE.exec(ref)?.[1]);
  return origins;
}

function configuredRegisterOriginLabel(): RegisterOriginLabel {
  try {
    const rootDir = specdojoRootDir();
    return registerOriginLabelFromConfig(rootDir, loadConfig(rootDir).config);
  } catch {
    return defaultRegisterOriginLabel;
  }
}

export function isRegisterItemTriaged(events: readonly RegisterEventV1[]): boolean {
  return events.some((event) => event.action === "triage");
}

/**
 * 項目が受信箱に載る（よそから来た・open・未仕分け）なら起票元を、載らないなら undefined を返す。
 * `collectRegisterInboxEntries` と `coordinator collect` が同じ判定に使う。
 */
export function registerInboxOrigins(
  item: Pick<PjrItem, "status" | "derivedFrom">,
  events: readonly RegisterEventV1[],
  receivingProjectId: string,
  originLabel: RegisterOriginLabel = defaultRegisterOriginLabel,
): string[] | undefined {
  if (item.status !== "open" || isRegisterItemTriaged(events)) return undefined;
  const origins = registerItemOriginProjects(item, events, receivingProjectId, originLabel);
  return origins.length > 0 ? origins : undefined;
}

/** 受信箱の項目（よそから来た・open・未仕分け）を起票の古い順に返す。 */
export function collectRegisterInboxEntries(
  paths: RegisterPaths,
  views: readonly RegisterItemView[],
): RegisterInboxEntry[] {
  const entries: { entry: RegisterInboxEntry; added: string }[] = [];
  const originLabel = configuredRegisterOriginLabel();
  for (const view of views) {
    if (view.item.status !== "open" || !view.ticketPath) continue;
    const events = readRegisterItemEvents(paths, view.id);
    const origins = registerInboxOrigins(view.item, events, paths.projectId, originLabel);
    if (!origins) continue;
    const added = events.find((event) => event.action === "add")?.ts ?? view.item.registeredAt;
    entries.push({ entry: { view, origins }, added });
  }
  return entries
    .sort((a, b) =>
      a.added === b.added
        ? a.entry.view.id < b.entry.view.id
          ? -1
          : 1
        : a.added < b.added
          ? -1
          : 1,
    )
    .map(({ entry }) => entry);
}

export type RegisterTriageRecord = {
  date: string;
  by: string;
  currentPriority: string;
  priorityProposal?: string;
  note: string;
  created: readonly { id: string; type: string }[];
};

/** 個票の「入力」へ足す仕分けの 1 行。優先度は案として書き、frontmatter の priority は変えない。 */
export function formatRegisterTriageInput(
  record: RegisterTriageRecord,
  locale?: OutputLocale,
): string {
  const t = registerTranslator(locale);
  const { date, by, priorityProposal: proposal, currentPriority: current } = record;
  const body: string[] = [];
  if (proposal) body.push(t("triage.priority", { proposal, current }));
  if (record.note.trim()) {
    body.push(t("triage.reason", { note: record.note.trim().replace(/\s+/g, " ") }));
  }
  if (record.created.length > 0) {
    const items = record.created.map((item) =>
      t("triage.createdItem", { id: item.id, type: item.type }),
    );
    body.push(t("triage.created", { items: items.join(t("common.listSeparator")) }));
  }
  return t("triage.entry", {
    date,
    by,
    body: body.join(t("triage.sentenceSeparator")) || t("triage.only"),
  });
}

/**
 * 仕分けを個票へ書いた後の内容を返す。受信箱に無い項目（よそから来ていない・open でない・
 * 仕分け済み）は拒否し、同じ項目を二重に仕分けない。
 */
export function applyRegisterTriage(opts: {
  paths: RegisterPaths;
  view: RegisterItemView;
  events: readonly RegisterEventV1[];
  content: string;
  record: RegisterTriageRecord;
}): string {
  const { view } = opts;
  if (isRegisterItemTriaged(opts.events)) {
    throw new Error(`${view.id} is already triaged; the inbox does not triage an item twice.`);
  }
  if (view.item.status !== "open") {
    throw new Error(`${view.id} is not in the inbox: status is "${view.item.status}", not open.`);
  }
  if (registerItemOriginProjects(view.item, opts.events, opts.paths.projectId).length === 0) {
    throw new Error(`${view.id} is not in the inbox: it did not come from another project.`);
  }
  const proposal = opts.record.priorityProposal;
  if (proposal !== undefined && !(VALID_PRIORITIES as readonly string[]).includes(proposal)) {
    throw new Error(
      `Invalid priority proposal: "${proposal}". Must be one of: ${VALID_PRIORITIES.join(", ")}`,
    );
  }
  return setRegisterInput(opts.content, [
    ...(view.item.inputs ?? []),
    formatRegisterTriageInput(opts.record, opts.paths.locale),
  ]);
}

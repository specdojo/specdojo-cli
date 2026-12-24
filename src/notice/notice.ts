// 版に付けて配る「移行のお知らせ」（PJR-XDAY）。
//
// お知らせは package の templates/notices/<id>.yaml に置き、notice.schema.yaml で検査する。
// 当てはまるかの判定は宣言的な条件（ファイルやディレクトリの有無、ディレクトリの直下のファイル、
// 名前の形（glob）に合うファイル、設定のキーの有無）だけで書き、
// 配った定義から利用者の環境でコマンドを流すことはしない。起票済みかどうかは、登録簿の個票に
// 残した印（`notice:<id>`）で見分ける。

import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import { gitEnvironment } from "../shared/git.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import {
  getProjectExecutionPath,
  getProjectRegisterPath,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { load } from "../shared/yaml.js";
import { compareVersions } from "../update/version.js";
import { noticeTranslator, type NoticeTranslator } from "./messages/index.js";

export const NOTICES_DIRECTORY = path.join("templates", "notices");
export const NOTICE_SCHEMA_PATH = path.join(
  "docs",
  "specdojo",
  "schemas",
  "v1",
  "notice.schema.yaml",
);

export type NoticeCondition = {
  path_exists?: string;
  path_missing?: string;
  dir_has_files?: string;
  dir_has_direct_files?: string;
  files_match?: string;
  files_contain?: { glob: string; pattern: string };
  config_key_present?: string;
  config_key_missing?: string;
};

export type NoticeConditionGroup = { all?: NoticeCondition[]; any?: NoticeCondition[] };

/** `edit_config` の 1 つの操作（キーは project の設定の中の `.` 区切り）。 */
export type NoticeConfigOperation =
  | { move: { from: string; to: string } }
  | { copy: { from: string; to: string } }
  | { delete: string }
  | { require_missing: { key: string; message: string } };

/**
 * 移行の 1 段（PJR-370Y）。流すのは `@specdojo/update` だけで、本体は示すだけ。
 * 文字列の段は人が行う段（`manual`）として読む（後方互換）。
 */
export type NoticeStep =
  | string
  | {
      when: "before_install" | "after_install";
      version?: "installed" | "target";
      description?: string;
      run?: string[];
      edit_config?: NoticeConfigOperation[];
      manual?: string;
    };

export type Notice = {
  id: string;
  title: string;
  versions: { min: string; below?: string };
  /**
   * 古い版のうちに済ませる移行（PJR-YZEV）。`specdojo update` は、この印のあるお知らせが
   * 上げる先の版で範囲に入り、利用リポジトリに当てはまるとき、新しい版を入れる前に止まる。
   */
  before_update?: boolean;
  applies_when: NoticeConditionGroup;
  summary: string;
  steps: NoticeStep[];
  verification: string[];
  todo: {
    title: string;
    priority?: "high" | "medium" | "low";
    owner?: string;
    done_criteria: string[];
  };
};

export type NoticeProject = {
  repoRoot: string;
  projectId: string;
  project: SpecDojoProjectConfig;
};

export type NoticeState = "pending" | "filed" | "not-applicable" | "out-of-version";

export type NoticeEvaluation = {
  projectId: string;
  notice: Notice;
  state: NoticeState;
};

/** 個票に残す印。`notice apply` が入力の行に書き、起票済みの判定に使う。 */
export function noticeMarker(id: string): string {
  return `notice:${id}`;
}

const MARKER_PATTERN = /`notice:([a-z0-9][a-z0-9-]*)`/gu;

const Ajv2020 = Ajv2020Module.default;
const validators = new Map<string, ValidateFunction>();

function validatorFor(schemaPath: string): ValidateFunction {
  let validate = validators.get(schemaPath);
  if (!validate) {
    const schema = load(readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
    validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
    validators.set(schemaPath, validate);
  }
  return validate;
}

/** package の templates/notices/*.yaml を読み、schema で検査して ID 順に返す。置き場が無ければ空。 */
export function loadNotices(packageRoot: string): Notice[] {
  const directory = path.join(packageRoot, NOTICES_DIRECTORY);
  if (!existsSync(directory)) return [];
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".yaml"))
    .sort();
  if (files.length === 0) return [];
  const schemaPath = path.join(packageRoot, NOTICE_SCHEMA_PATH);
  if (!existsSync(schemaPath)) {
    throw new Error(`Notice schema not found: ${schemaPath}`);
  }
  const validate = validatorFor(schemaPath);
  const problems: string[] = [];
  const notices: Notice[] = [];
  for (const file of files) {
    const filePath = path.join(directory, file);
    let data: unknown;
    try {
      data = load(readFileSync(filePath, "utf8"));
    } catch (error) {
      problems.push(`${filePath}: invalid YAML: ${(error as Error).message}`);
      continue;
    }
    if (!validate(data)) {
      for (const error of validate.errors ?? []) {
        problems.push(`${filePath}: ${error.instancePath || "/"} ${error.message ?? "is invalid"}`);
      }
      continue;
    }
    const notice = data as Notice;
    if (`${notice.id}.yaml` !== file) {
      problems.push(`${filePath}: id "${notice.id}" must match the file name`);
      continue;
    }
    const conditions = notice.applies_when.all ?? notice.applies_when.any ?? [];
    let validPatterns = true;
    for (const condition of conditions) {
      if (!condition.files_contain) continue;
      try {
        new RegExp(condition.files_contain.pattern, "u");
      } catch {
        problems.push(
          `${filePath}: /applies_when files_contain pattern must be a JavaScript regular expression`,
        );
        validPatterns = false;
      }
    }
    if (validPatterns) notices.push(notice);
  }
  if (problems.length > 0) {
    throw new Error(`Invalid migration notice definitions:\n  ${problems.join("\n  ")}`);
  }
  return notices;
}

/** 動いている specdojo の版がお知らせの版の範囲に入るか。 */
export function noticeVersionApplies(notice: Notice, version: string): boolean {
  if (compareVersions(version, notice.versions.min) < 0) return false;
  return notice.versions.below === undefined || compareVersions(version, notice.versions.below) < 0;
}

function placeholderValues(project: NoticeProject): Record<string, string | undefined> {
  return {
    project_id: project.projectId,
    base_path: project.project.base_path?.trim() || ".",
    execution_path: getProjectExecutionPath(project.project),
    project_register_path: getProjectRegisterPath(project.project),
  };
}

/** `{execution_path}` などを project の値に置き換える。値の無い置き換えがあれば undefined。 */
export function expandNoticeText(text: string, project: NoticeProject): string | undefined {
  const values = placeholderValues(project);
  let unresolved = false;
  const expanded = text.replace(/\{([a-z_]+)\}/gu, (whole, key: string) => {
    if (!(key in values)) return whole;
    const value = values[key];
    if (value === undefined) {
      unresolved = true;
      return whole;
    }
    return value;
  });
  return unresolved ? undefined : expanded;
}

/** 説明や手順の文に使う置き換え。値の無いものは元の `{...}` のまま残す。 */
function expandForDisplay(text: string, project: NoticeProject): string {
  return expandNoticeText(text, project) ?? text;
}

function resolveConditionPath(template: string, project: NoticeProject): string | undefined {
  const expanded = expandNoticeText(template, project);
  if (expanded === undefined) return undefined;
  const root = path.resolve(project.repoRoot);
  const resolved = path.resolve(root, expanded);
  const relative = path.relative(root, resolved);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Notice path is outside the repository: ${template} -> ${resolved}`);
  }
  return resolved;
}

function hasRegularFile(directory: string): boolean {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  // symlink は辿らない。配った定義の条件で、リポジトリの外を読みに行かないため。
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile()) return true;
    if (entry.isDirectory() && hasRegularFile(path.join(directory, entry.name))) return true;
  }
  return false;
}

function hasDirectRegularFile(directory: string): boolean {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  return readdirSync(directory, { withFileTypes: true }).some((entry) => entry.isFile());
}

/** 1 つの区切りの glob（`*`・`?`・`[...]`）を正規表現にする。`/` はまたがない。 */
function globSegmentPattern(segment: string): RegExp {
  let source = "";
  for (let index = 0; index < segment.length; index += 1) {
    const char = segment[index] as string;
    if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "[") {
      const end = segment.indexOf("]", index + 2);
      if (end < 0) {
        source += "\\[";
        continue;
      }
      const body = segment.slice(index + 1, end);
      const negated = body.startsWith("!");
      const members = (negated ? body.slice(1) : body).replace(/[\\\]^]/gu, "\\$&");
      source += `[${negated ? "^" : ""}${members}]`;
      index = end;
    } else source += char.replace(/[.+^${}()|\\\]]/gu, "\\$&");
  }
  return new RegExp(`^${source}$`, "u");
}

/**
 * glob（区切りごとの `*`・`?`・`[...]` と、任意の深さの `**`）に合う普通のファイルがあるか。
 * symlink は辿らない。
 */
function hasMatchingFile(directory: string, segments: readonly string[]): boolean {
  if (segments.length === 0) return false;
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return false;
  const [head, ...rest] = segments as [string, ...string[]];
  const entries = readdirSync(directory, { withFileTypes: true });
  if (head === "**") {
    if (hasMatchingFile(directory, rest)) return true;
    return entries.some(
      (entry) => entry.isDirectory() && hasMatchingFile(path.join(directory, entry.name), segments),
    );
  }
  const pattern = globSegmentPattern(head);
  return entries.some((entry) => {
    if (!pattern.test(entry.name)) return false;
    if (rest.length === 0) return entry.isFile();
    return entry.isDirectory() && hasMatchingFile(path.join(directory, entry.name), rest);
  });
}

/** glob の前の、ワイルドカードを含まない区切りまでを置き場とし、残りを glob の区切りとする。 */
function splitGlob(template: string): { base: string; segments: string[] } {
  const parts = template.split("/");
  const first = parts.findIndex((part) => /[*?[]/u.test(part));
  if (first < 0) return { base: parts.slice(0, -1).join("/") || ".", segments: parts.slice(-1) };
  return { base: parts.slice(0, first).join("/") || ".", segments: parts.slice(first) };
}

/** 内容を読む条件は repository root から辿り、秘密や symlink を除外する。 */
function matchingContent(directory: string, segments: readonly string[], pattern: RegExp): boolean {
  if (!segments.length || !existsSync(directory) || !lstatSync(directory).isDirectory())
    return false;
  const [head, ...rest] = segments as [string, ...string[]];
  if (head === "**" && matchingContent(directory, rest, pattern)) return true;
  const matcher = head === "**" ? undefined : globSegmentPattern(head);
  return readdirSync(directory, { withFileTypes: true }).some((entry) => {
    if (
      [".git", "node_modules", "secrets"].includes(entry.name) ||
      entry.name === ".env" ||
      entry.name.startsWith(".env.")
    )
      return false;
    if (matcher && !matcher.test(entry.name)) return false;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory())
      return matchingContent(target, head === "**" ? segments : rest, pattern);
    return rest.length === 0 && entry.isFile() && pattern.test(readFileSync(target, "utf8"));
  });
}

function hasConfigKey(project: SpecDojoProjectConfig, key: string): boolean {
  let current: unknown = project;
  for (const part of key.split(".")) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) return false;
    current = (current as Record<string, unknown>)[part];
  }
  return current !== undefined;
}

export function evaluateNoticeCondition(
  condition: NoticeCondition,
  project: NoticeProject,
): boolean {
  if (condition.config_key_present !== undefined) {
    return hasConfigKey(project.project, condition.config_key_present);
  }
  if (condition.config_key_missing !== undefined) {
    return !hasConfigKey(project.project, condition.config_key_missing);
  }
  if (condition.files_contain !== undefined) {
    const expanded = expandNoticeText(condition.files_contain.glob, project);
    if (expanded === undefined) return false;
    resolveConditionPath(expanded, project);
    const segments = expanded.split("/").filter((part) => part && part !== ".");
    return matchingContent(
      path.resolve(project.repoRoot),
      segments,
      new RegExp(condition.files_contain.pattern, "u"),
    );
  }
  if (condition.files_match !== undefined) {
    const { base, segments } = splitGlob(condition.files_match);
    const directory = resolveConditionPath(base, project);
    if (directory === undefined) return false;
    return hasMatchingFile(directory, segments);
  }
  const template =
    condition.path_exists ??
    condition.path_missing ??
    condition.dir_has_files ??
    condition.dir_has_direct_files;
  if (template === undefined) return false;
  // 置き換えの値が無い（登録簿の置き場が無いなど）ときは、どの条件も当てはまらないとみなす。
  const target = resolveConditionPath(template, project);
  if (target === undefined) return false;
  if (condition.path_exists !== undefined) return existsSync(target);
  if (condition.path_missing !== undefined) return !existsSync(target);
  if (condition.dir_has_direct_files !== undefined) return hasDirectRegularFile(target);
  return hasRegularFile(target);
}

export function noticeConditionsApply(notice: Notice, project: NoticeProject): boolean {
  const group = notice.applies_when;
  if (group.all) return group.all.every((condition) => evaluateNoticeCondition(condition, project));
  if (group.any) return group.any.some((condition) => evaluateNoticeCondition(condition, project));
  return false;
}

function collectMarkers(content: string, into: Set<string>): void {
  for (const match of content.matchAll(MARKER_PATTERN)) into.add(match[1] as string);
}

function scanMarkdownFiles(directory: string, into: Set<string>): void {
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") scanMarkdownFiles(entryPath, into);
    } else if (
      entry.isFile() &&
      /^pjr-.*\.md$/u.test(entry.name) &&
      entry.name !== "pjr-index.md"
    ) {
      collectMarkers(readFileSync(entryPath, "utf8"), into);
    }
  }
}

/**
 * 登録簿の個票に残した印から、起票済みのお知らせ ID を集める。
 * 同期の専用ブランチを使う project では、作業ツリーへまだ届いていない個票もあるため、
 * ローカルにある同期ブランチとその追跡ブランチの登録簿も `git grep` で読む。
 */
export function filedNoticeIds(project: NoticeProject): Set<string> {
  const ids = new Set<string>();
  const registerPath = getProjectRegisterPath(project.project);
  if (!registerPath) return ids;
  scanMarkdownFiles(path.resolve(project.repoRoot, registerPath), ids);
  const sync = registerSyncBranchName(project.projectId, project.project);
  if (!sync) return ids;
  // ローカルの同期ブランチと、`git fetch` で取り込んだ追跡ブランチの両方を読む。完全な ref 名で
  // 渡し、設定のブランチ名が `-` で始まっても git の option と取り違えないようにする。
  for (const ref of [`refs/heads/${sync.branch}`, `refs/remotes/${sync.remote}/${sync.branch}`]) {
    const verified = spawnSync("git", ["rev-parse", "--verify", "--quiet", ref], {
      cwd: project.repoRoot,
      encoding: "utf8",
      env: gitEnvironment(),
    });
    if (verified.status !== 0) continue;
    const result = spawnSync(
      "git",
      ["grep", "-h", "-o", "-E", "`notice:[a-z0-9][a-z0-9-]*`", ref, "--", registerPath],
      { cwd: project.repoRoot, encoding: "utf8", env: gitEnvironment() },
    );
    // 一致が無いとき（status 1）は何も足さない。
    if (result.status === 0) collectMarkers(result.stdout, ids);
  }
  return ids;
}

/** 設定の project を ID 順に並べる。`projectId` を渡すとその project だけ。 */
export function noticeProjects(
  repoRoot: string,
  config: SpecDojoConfig,
  projectId?: string,
): NoticeProject[] {
  if (projectId !== undefined) {
    const project = config.projects[projectId];
    if (!project) throw new Error(`Unknown project: ${projectId}`);
    return [{ repoRoot, projectId, project }];
  }
  return Object.keys(config.projects)
    .sort()
    .map((id) => ({
      repoRoot,
      projectId: id,
      project: config.projects[id] as SpecDojoProjectConfig,
    }));
}

/** project ごとに各お知らせの状態を決める。 */
export function evaluateNotices(
  notices: readonly Notice[],
  projects: readonly NoticeProject[],
  version: string,
): NoticeEvaluation[] {
  const evaluations: NoticeEvaluation[] = [];
  for (const project of projects) {
    const filed = filedNoticeIds(project);
    for (const notice of notices) {
      let state: NoticeState;
      if (!noticeVersionApplies(notice, version)) state = "out-of-version";
      else if (filed.has(notice.id)) state = "filed";
      else if (!noticeConditionsApply(notice, project)) state = "not-applicable";
      else state = "pending";
      evaluations.push({ projectId: project.projectId, notice, state });
    }
  }
  return evaluations;
}

export function pendingNotices(evaluations: readonly NoticeEvaluation[]): NoticeEvaluation[] {
  return evaluations.filter((evaluation) => evaluation.state === "pending");
}

/** `doctor`・`update` で出す、当てはまるお知らせの一覧。無ければ空文字。 */
export function formatPendingNotices(evaluations: readonly NoticeEvaluation[]): string {
  const pending = pendingNotices(evaluations);
  if (pending.length === 0) return "";
  const lines = ["Migration notices that apply to your projects:"];
  for (const { projectId, notice } of pending) {
    lines.push(`  - ${projectId}: ${notice.id} — ${notice.title}`);
  }
  const projectIds = [...new Set(pending.map((evaluation) => evaluation.projectId))];
  lines.push("To file them as todo items in the project's register:");
  for (const projectId of projectIds) {
    lines.push(`  npx specdojo notice apply --project ${projectId} --dry-run`);
  }
  return `${lines.join("\n")}\n`;
}

/** `specdojo update` を入れる前に止める、古い版のうちに済ませる移行。 */
export type BeforeUpdateNotice = { project: NoticeProject; notice: Notice };

/**
 * `before_update` のお知らせのうち、今の版では範囲の外で上げる先の版で範囲に入り、project に
 * 当てはまるものを返す（PJR-YZEV）。起票済みでも、当てはまる（移行を終えていない）うちは返す。
 * 今の版で既に範囲に入るお知らせは、上げる前に止めても直らないため返さない。
 */
export function beforeUpdateNotices(
  notices: readonly Notice[],
  projects: readonly NoticeProject[],
  currentVersion: string,
  targetVersion: string,
): BeforeUpdateNotice[] {
  const found: BeforeUpdateNotice[] = [];
  for (const project of projects) {
    for (const notice of notices) {
      if (!notice.before_update) continue;
      if (!noticeVersionApplies(notice, targetVersion)) continue;
      if (noticeVersionApplies(notice, currentVersion)) continue;
      if (noticeConditionsApply(notice, project)) found.push({ project, notice });
    }
  }
  return found;
}

/** update が止まるときに示す、移行の手順と確かめ方。無ければ空文字。 */
export function formatBeforeUpdateNotices(
  found: readonly BeforeUpdateNotice[],
  currentVersion: string,
  targetVersion: string,
  locale?: OutputLocale,
): string {
  if (found.length === 0) return "";
  const lines = [
    `Migrations to finish with specdojo ${currentVersion} before installing ${targetVersion}:`,
  ];
  for (const { project, notice } of found) {
    const expand = (text: string) => singleLine(expandForDisplay(text, project));
    lines.push("", `== ${project.projectId}: ${notice.id} — ${expand(notice.title)}`);
    lines.push(expand(notice.summary));
    lines.push("Steps:");
    notice.steps.forEach((step, index) =>
      lines.push(`  ${index + 1}. ${expand(noticeStepText(step, locale))}`),
    );
    lines.push("Verify:");
    for (const line of notice.verification) lines.push(`  - ${expand(line)}`);
  }
  return `${lines.join("\n")}\n`;
}

function configOperationText(operation: NoticeConfigOperation, t: NoticeTranslator): string {
  if ("move" in operation) return `\`${operation.move.from}\` → \`${operation.move.to}\``;
  if ("copy" in operation) return t("operation.copy", operation.copy);
  if ("delete" in operation) return t("operation.delete", { key: operation.delete });
  return t("operation.requireMissing", { key: operation.require_missing.key });
}

/**
 * 段を示す文にする（PJR-370Y）。文字列の段はそのまま、`run` は流すコマンド、`edit_config` は
 * 設定の書き換え、`manual` は人が行うことを、流す時を添えて返す。置き換え（`{project_id}` など）は
 * 呼び出し側で行う。お知らせに書かれた文は訳さない。
 */
export function noticeStepText(step: NoticeStep, locale?: OutputLocale): string {
  if (typeof step === "string") return step;
  const t = noticeTranslator(locale);
  const beforeInstall = step.when === "before_install";
  const description = step.description ? `${step.description} ` : "";
  if (step.run) {
    return t("step.run", {
      phase: t(beforeInstall ? "phase.before" : "phase.after"),
      description,
      command: `npx specdojo ${step.run.join(" ")}`,
    });
  }
  if (step.edit_config) {
    return t("step.editConfig", {
      description,
      operations: step.edit_config
        .map((operation) => configOperationText(operation, t))
        .join(t("common.listSeparator")),
    });
  }
  const action = step.manual ?? "";
  return beforeInstall ? t("step.manualBefore", { action }) : t("step.manualAfter", { action });
}

function tableCell(text: string): string {
  return text.replace(/\s+/gu, " ").trim().replaceAll("|", "\\|");
}

function singleLine(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/** `register add --batch` の 1 項目（snake_case のキー）を組み立てる。 */
export function noticeBatchItem(
  notice: Notice,
  project: NoticeProject,
  version: string,
  locale?: OutputLocale,
): Record<string, unknown> {
  const t = noticeTranslator(locale);
  const expand = (text: string) => expandForDisplay(text, project);
  const criteria = [...notice.todo.done_criteria, ...notice.verification].map(
    (line) => `- ${singleLine(expand(line))}`,
  );
  const rows = notice.steps.map(
    (step, index) =>
      `| ${index + 1} | ${tableCell(expand(noticeStepText(step, locale)))} | - | open | - |`,
  );
  return {
    type: "todo",
    title: singleLine(expand(notice.todo.title)),
    topic: `notice-${notice.id}`,
    description: singleLine(expand(notice.summary)),
    priority: notice.todo.priority ?? "medium",
    ...(notice.todo.owner ? { owner: notice.todo.owner } : {}),
    input: [t("ticket.input", { version, marker: noticeMarker(notice.id) })],
    // 個票の雛形と章の名前はどちらも output_locale の言語。register はもう片方の言語の名前でも見つける。
    sections: {
      [t("ticket.completion")]: `${criteria.join("\n")}\n`,
      [t("ticket.workItems")]: [
        t("ticket.workHeader"),
        "| --- | ---- | ---- | ---- | ---- |",
        ...rows,
        "",
      ].join("\n"),
    },
  };
}

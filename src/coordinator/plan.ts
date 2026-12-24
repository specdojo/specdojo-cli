// 統括の実行計画（PJR-QP49）。統括が選んだ項目と理由を `coordinator collect` の結果と照らして
// 「<YYYY-MM-DD> の実行計画」の decision の決定内容の表にし、承認のときは表を正規化した sha256 を
// close の `--reason` の先頭に残す。期限と要約値を確かめる関数は、付与（grant）からも使えるよう純関数にする。
// 設計は specdojo:coordinator-orchestrator-guide の「実行計画と承認の記録」。
import { createHash } from "node:crypto";
import { timestampFromDateInTimeZone } from "../register/date.js";
import { DEFAULT_DAILY_AUTOPILOT_LIMIT } from "../shared/coordinator-config.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { load } from "../shared/yaml.js";
import { isUnreadableRow, type CoordinatorCollectResult } from "./collect.js";
import {
  COORDINATOR_TRANSLATORS,
  coordinatorTranslator,
  type CoordinatorTranslator,
} from "./messages/index.js";

/**
 * 計画 1 つに入れられる項目の上限の既定（1 日 10 件）。実際の値は統括の設定
 * `coordinator.limits.daily_autopilot` を読む（`resolveCoordinatorLimits`）。project ごとの同時件数は
 * 夜間実行の並列数に任せる。
 */
export const PLAN_DAILY_LIMIT = DEFAULT_DAILY_AUTOPILOT_LIMIT;

/** 計画の decision の「決定内容」の章の名前。読むときは設定の言語によらず、どの言語の名前も受ける。 */
export function planSection(locale?: OutputLocale): string {
  return coordinatorTranslator(locale)("plan.section");
}

function planTableHeader(t: CoordinatorTranslator): string[] {
  return [
    t("plan.column.order"),
    "ref",
    "repository",
    t("plan.column.reason"),
    t("plan.column.difficulty"),
  ];
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const PLAN_DIGEST_PREFIX = "plan-digest=sha256:";
const PLAN_DIGEST_RE = /^plan-digest=sha256:([0-9a-f]{64})(?:\s|$)/;

/** 計画の決定内容の表の 1 行。 */
export type PlanRow = {
  order: number;
  ref: string;
  repository: string;
  reason: string;
  difficulty: string;
};

/** `--input` の YAML の 1 項目。 */
export type PlanInputItem = { ref: string; reason: string; repository?: string };

export function planTitle(date: string, locale?: OutputLocale): string {
  return coordinatorTranslator(locale)("plan.title", { date });
}

/** エラーで示す、計画の題の形。 */
export function planTitleFormat(locale?: OutputLocale): string {
  return planTitle("<YYYY-MM-DD>", locale);
}

export function planDescription(date: string, count: number, locale?: OutputLocale): string {
  return coordinatorTranslator(locale)("plan.description", { date, count });
}

/** 実在する `YYYY-MM-DD` か。 */
export function isCalendarDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * 題「`<YYYY-MM-DD>` の実行計画」（英語は `Execution plan for <YYYY-MM-DD>`）から日付を取る。
 * どの言語の計画の題でもなければ `undefined`。
 */
export function planDateFromTitle(title: string): string | undefined {
  const text = title.trim();
  const date = /\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
  if (date === undefined || !isCalendarDate(date)) return undefined;
  return COORDINATOR_TRANSLATORS.some((t) => t("plan.title", { date }) === text) ? date : undefined;
}

/**
 * 計画の有効期間の終わり（含まない）。題の日付の翌日の 0 時（`register_date_timezone` の壁時計）を
 * UTC の `YYYY-MM-DDTHH:MM:SSZ` で返す。
 */
export function planValidUntil(date: string, timeZone: string): string {
  if (!isCalendarDate(date)) throw new Error(`Invalid plan date: "${date}". Must be YYYY-MM-DD`);
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  return timestampFromDateInTimeZone(next, timeZone, "00:00:00");
}

/** 題の日付の終わりまでなら有効。期限を過ぎた計画では付与できない。 */
export function isPlanValid(date: string, timeZone: string, now: Date = new Date()): boolean {
  return now.getTime() < new Date(planValidUntil(date, timeZone)).getTime();
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeCell(value: string): string {
  return oneLine(value).replace(/[\\|]/g, "\\$&");
}

function splitRow(line: string): string[] {
  const text = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [""];
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === "\\" && (text[index + 1] === "\\" || text[index + 1] === "|")) {
      cells[cells.length - 1] += text[++index];
    } else if (character === "|") {
      cells.push("");
    } else {
      cells[cells.length - 1] += character;
    }
  }
  return cells.map((cell) => cell.trim());
}

/** 決定内容の表（Markdown）を書く。列は `順・ref・repository・理由・難しさ`。 */
export function renderPlanTable(rows: readonly PlanRow[], locale?: OutputLocale): string {
  const header = planTableHeader(coordinatorTranslator(locale));
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map(
      (row) =>
        `| ${row.order} | ${escapeCell(row.ref)} | ${escapeCell(row.repository)} | ` +
        `${escapeCell(row.reason)} | ${escapeCell(row.difficulty)} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}

/**
 * 決定内容の章の本文から表の行を読む。表が無い・列が違う・行が不正なら理由つきで投げる。
 * 列の名前はどの言語でも読み、`locale` はエラーの文にだけ使う。
 */
export function parsePlanTable(sectionBody: string, locale?: OutputLocale): PlanRow[] {
  const tableLines = sectionBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"));
  if (tableLines.length < 2) {
    throw new Error(`The "${planSection(locale)}" section has no plan table`);
  }
  const header = splitRow(tableLines[0]);
  const expected = planTableHeader(coordinatorTranslator(locale));
  const found = header.join("\u0000");
  if (!COORDINATOR_TRANSLATORS.some((t) => planTableHeader(t).join("\u0000") === found)) {
    throw new Error(
      `The plan table header must be: ${expected.join(" | ")} (got: ${header.join(" | ")})`,
    );
  }
  const body = tableLines.slice(2);
  if (body.length === 0) throw new Error("The plan table has no rows");
  return body.map((line, index) => {
    const cells = splitRow(line);
    if (cells.length !== expected.length) {
      throw new Error(`Plan table row ${index + 1} must have ${expected.length} columns`);
    }
    const order = Number(cells[0]);
    if (!Number.isInteger(order) || order < 1) {
      throw new Error(`Plan table row ${index + 1}: "${cells[0]}" is not a positive integer order`);
    }
    return {
      order,
      ref: cells[1],
      repository: cells[2],
      reason: cells[3],
      difficulty: cells[4],
    };
  });
}

/** 表の正規化。空白の違い・列幅の整形・区切り行では変わらず、行の値と並びが変われば変わる。 */
export function normalizePlanRows(rows: readonly PlanRow[]): string {
  return rows
    .map((row) =>
      [String(row.order), row.ref, row.repository, row.reason, row.difficulty]
        .map(oneLine)
        .join("\t"),
    )
    .join("\n");
}

export function computePlanDigest(rows: readonly PlanRow[]): string {
  return createHash("sha256").update(normalizePlanRows(rows), "utf8").digest("hex");
}

/** close の `--reason` に付ける。先頭が `plan-digest=sha256:<hex>`、続けて承認の理由。 */
export function planDigestReason(digest: string, reason: string): string {
  return `${PLAN_DIGEST_PREFIX}${digest} ${oneLine(reason)}`.trim();
}

/** `--reason` の先頭の要約値（16 進 64 桁）を返す。無ければ `undefined`。 */
export function parsePlanDigestFromReason(reason: string): string | undefined {
  return PLAN_DIGEST_RE.exec(reason.trim())?.[1];
}

/** 個票の本文から決定内容の章の本文を取る。章の名前はどの言語でも読む。 */
export function extractPlanSection(ticketContent: string, locale?: OutputLocale): string {
  const lines = ticketContent.split(/\r?\n/);
  const names = COORDINATOR_TRANSLATORS.map((t) => t("plan.section"));
  const start = lines.findIndex((line) => {
    const match = /^##\s+(?:\d+(?:\.\d+)*\.?\s+)?(.+?)\s*$/.exec(line);
    return match !== null && names.includes(match[1]);
  });
  if (start < 0) throw new Error(`The ticket has no "${planSection(locale)}" section`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s/.test(line));
  return (end < 0 ? rest : rest.slice(0, end)).join("\n");
}

export type PlanDigestCheck = { ok: true; digest: string } | { ok: false; reason: string };

/**
 * decided 後の表から要約値を計算し直し、`--reason` に残した値と比べる。付与（grant）が使う。
 * 値が無い・表が読めない・値が違うときは理由つきで `ok: false` を返す。
 */
export function verifyPlanDigest(
  ticketContent: string,
  closeReason: string,
  locale?: OutputLocale,
): PlanDigestCheck {
  const recorded = parsePlanDigestFromReason(closeReason);
  if (!recorded) {
    return { ok: false, reason: `the close reason does not start with ${PLAN_DIGEST_PREFIX}<hex>` };
  }
  let digest: string;
  try {
    digest = computePlanDigest(parsePlanTable(extractPlanSection(ticketContent, locale), locale));
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  if (digest !== recorded) {
    return {
      ok: false,
      reason: `plan digest mismatch: recorded sha256:${recorded}, recomputed sha256:${digest}`,
    };
  }
  return { ok: true, digest };
}

/** `--input` の YAML（`items: [{ref, reason}]`）を読む。 */
export function parsePlanInput(yamlText: string): PlanInputItem[] {
  const data = load(yamlText) as unknown;
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object"
      ? (data as { items?: unknown }).items
      : undefined;
  if (!Array.isArray(list)) throw new Error("The plan input must be a YAML list `items:`");
  return list.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`items[${index}] must be a mapping with ref and reason`);
    }
    const { ref, reason, repository } = entry as Record<string, unknown>;
    if (typeof ref !== "string" || !ref.trim()) throw new Error(`items[${index}].ref is required`);
    if (typeof reason !== "string" || !reason.trim()) {
      throw new Error(`items[${index}].reason is required`);
    }
    if (repository !== undefined && typeof repository !== "string") {
      throw new Error(`items[${index}].repository must be a string`);
    }
    return {
      ref: ref.trim(),
      reason: oneLine(reason),
      ...(repository ? { repository: repository.trim() } : {}),
    };
  });
}

/**
 * 統括が選んだ項目を collect の結果と照らして計画の行にする。collect に無い項目・open でない項目・
 * 依存が止めている項目・todo と issue でない項目・重複・1 日の上限を超える案は、理由をまとめて投げる。
 */
export function buildPlanRows(
  items: readonly PlanInputItem[],
  collected: CoordinatorCollectResult,
  limit: number = PLAN_DAILY_LIMIT,
): PlanRow[] {
  const errors: string[] = [];
  if (items.length === 0) errors.push("the plan has no items");
  if (items.length > limit) {
    errors.push(`the plan has ${items.length} items; the daily limit is ${limit}`);
  }
  const byRef = new Map(
    collected.rows.filter((row) => !isUnreadableRow(row)).map((row) => [row.ref, row]),
  );
  const unreadable = new Map(
    collected.rows.filter(isUnreadableRow).map((row) => [row.ref.replace(/:$/, ""), row.reason]),
  );
  const seen = new Set<string>();
  const rows: PlanRow[] = [];
  items.forEach((entry, index) => {
    const label = entry.ref;
    if (seen.has(entry.ref)) {
      errors.push(`${label}: listed more than once`);
      return;
    }
    seen.add(entry.ref);
    const row = byRef.get(entry.ref);
    if (!row || isUnreadableRow(row)) {
      const owner = entry.ref.split(":")[0];
      const why = unreadable.get(owner);
      errors.push(
        why
          ? `${label}: project ${owner} is unreadable (${why})`
          : `${label}: not in the coordinator collect result`,
      );
      return;
    }
    if (row.status !== "open") errors.push(`${label}: status is ${row.status}, not open`);
    if (row.type !== "todo" && row.type !== "issue") {
      errors.push(`${label}: type is ${row.type}; only todo and issue can be planned`);
    }
    if (row.depends_on.blocked) {
      errors.push(`${label}: blocked by dependency (${row.depends_on.reason ?? "unresolved"})`);
    }
    if (entry.repository !== undefined && entry.repository !== row.repository) {
      errors.push(`${label}: repository is ${row.repository}, not ${entry.repository}`);
    }
    rows.push({
      order: index + 1,
      ref: row.ref,
      repository: row.repository,
      reason: entry.reason,
      difficulty: row.difficulty ?? "-",
    });
  });
  if (errors.length > 0) {
    throw new Error(`Invalid plan:\n${errors.map((message) => `  - ${message}`).join("\n")}`);
  }
  return rows;
}

/** decision の「入力」に書く行。collect の実行時刻と、各 project の読んだ commit。 */
export function planInputLines(
  collected: CoordinatorCollectResult,
  locale?: OutputLocale,
): string[] {
  const t = coordinatorTranslator(locale);
  const lines = [t("plan.collectedAt", { time: collected.collected_at })];
  for (const { label, repository, status, refs, reason } of collected.projects) {
    const commits = refs.map((entry) => `\`${entry.ref}\` \`${entry.commit}\``).join(", ");
    lines.push(
      status === "read"
        ? t("plan.readCommits", {
            project: label,
            repository,
            commits: commits || t("common.none"),
          })
        : t("plan.unreadable", { project: label, repository, reason: reason ?? "unknown" }),
    );
  }
  return lines;
}

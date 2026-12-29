// `init`・`config init`・`devcontainer scaffold` が使う時間帯。
//
// 登録簿の日付（run.register_date_timezone）と Dev Container の時刻（containerEnv.TZ）を同じ値に
// するため、読み取りと画面の文をここにまとめる。

import { existsSync } from "node:fs";
import { join } from "node:path";
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import type { SpecDojoConfig } from "./specdojo-config.js";

/**
 * 実行した環境の時間帯。`utc` は、利用者の時間帯が UTC なのか、コンテナや CI の既定の UTC なのかを
 * 区別できないため、`zone` と分けて設定に書かない（書かなくても既定の UTC で同じ動きになる）。
 */
export type HostTimeZone =
  { status: "zone"; timeZone: string } | { status: "utc" } | { status: "unknown" };

/** `configured` は設定にある値、`unset` は設定に使える値が無いこと。どちらも環境からは読まない。 */
export type TimeZoneDecision =
  HostTimeZone | { status: "configured"; timeZone: string } | { status: "unset" };

const UTC_NAMES = /^(?:Etc\/)?(?:UTC|UCT|GMT(?:[+-]?0)?|Greenwich|Universal|Zulu)$/i;

/**
 * ICU が今も返す古い名前と、今の名前。Debian の tzdata は古い名前を別の package に分けており、
 * 古い名前を `TZ` に書くと、コンテナの `date` が黙って UTC になる。
 */
const CURRENT_NAMES: Readonly<Record<string, string>> = {
  "Africa/Asmera": "Africa/Asmara",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Coral_Harbour": "America/Atikokan",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Louisville": "America/Kentucky/Louisville",
  "America/Mendoza": "America/Argentina/Mendoza",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
};

/** 日付の計算に使える IANA の名前か。`+09:00` のようなずれと、ICU の `Etc/Unknown` は除く。 */
export function isIanaTimeZone(name: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(name) || name === "Etc/Unknown") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** 読み取った名前を分ける。使えない名前でも投げない。 */
export function classifyHostTimeZone(name: string | undefined): HostTimeZone {
  const read = name?.trim() ?? "";
  const current = CURRENT_NAMES[read];
  const timeZone = current !== undefined && isIanaTimeZone(current) ? current : read;
  if (!isIanaTimeZone(timeZone)) return { status: "unknown" };
  return UTC_NAMES.test(timeZone) ? { status: "utc" } : { status: "zone", timeZone };
}

/** 実行した環境の時間帯を読む。OS の設定か、`TZ` があればその値になる。 */
export function detectHostTimeZone(): HostTimeZone {
  try {
    return classifyHostTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return { status: "unknown" };
  }
}

/** 設定や `TZ` に書く値。書かないときは undefined。 */
export function decidedTimeZone(decision: TimeZoneDecision): string | undefined {
  return "timeZone" in decision ? decision.timeZone : undefined;
}

/**
 * Dev Container に使う時間帯。登録簿の日付と食い違わないよう、project があればその設定に従い、
 * 設定が無ければ環境の時間帯は使わない。project がまだ無ければ、後で `init` と `config init` が
 * 最初の project に書く値と同じく、環境から読む。
 */
export function devcontainerTimeZone(
  config: Pick<SpecDojoConfig, "current_project" | "projects"> | null,
): TimeZoneDecision {
  const projects = config?.projects ?? {};
  const ids = Object.keys(projects);
  if (ids.length === 0) return detectHostTimeZone();
  const current = config?.current_project;
  const project = projects[current !== undefined && ids.includes(current) ? current : ids[0]];
  // 検証していない設定も受けるため、文字列とは限らない。
  const value: unknown = project?.run?.register_date_timezone;
  const timeZone = typeof value === "string" ? value.trim() : "";
  return isIanaTimeZone(timeZone) ? { status: "configured", timeZone } : { status: "unset" };
}

/** 時間帯の決め方と、変える場所を示す文。 */
export function formatTimeZoneReport(opts: {
  decision: TimeZoneDecision;
  /** 登録簿の日付の設定を新しく書いた project。 */
  project?: string;
  /** Dev Container のファイルを作ったか（`created`）、前からあって変えていないか（`kept`）。 */
  devcontainer?: "created" | "kept";
  locale?: OutputLocale;
}): string {
  const { decision, project, devcontainer } = opts;
  const t = sharedTranslator(opts.locale);
  const lines = [
    t(`timeZone.${decision.status}`, { timeZone: decidedTimeZone(decision) ?? "" }),
    ...(project ? [`  - ${t("timeZone.registerPlace", { project })}`] : []),
    ...(devcontainer ? [`  - ${t(`timeZone.devcontainer.${devcontainer}`)}`] : []),
  ];
  return `${lines.join("\n")}\n`;
}

export function hasDevcontainer(repoRoot: string): boolean {
  return existsSync(join(repoRoot, ".devcontainer"));
}

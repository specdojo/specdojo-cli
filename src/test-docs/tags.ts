import { compareInFixedLocale } from "../shared/text.js";
import type { RequirementRef } from "./types.js";

// 要求の tag は `@req:<要求文書ID>:<項目ID>`。項目 ID の後ろに `:<下位項目>` が続く場合は上位の項目への
// 対応とする（書式と検査の意味の正本は cbt-test-code-rulebook の「テストの名前と契約」）。
const REQUIREMENT_TAG = /^@req:([^:\s]+):([^:\s]+)(?::\S+)?$/;
const PRIORITY_TAG = /^@p(\d)$/;
const TITLE_TAG = /(^|\s)(@[^\s,]+)/g;

export function normalizeTag(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

export function isRequirementTag(tag: string): boolean {
  return tag.startsWith("@req:");
}

// tag を要求の参照に分解する。書式に合わない `@req:` tag は null を返す。
export function parseRequirementTag(tag: string): RequirementRef | null {
  const match = REQUIREMENT_TAG.exec(tag);
  return match ? { docId: match[1], itemId: match[2] } : null;
}

// 設定や対象の表に書いた `<要求文書ID>:<項目ID>`（`@req:` は省いてよい）を参照にする。
export function parseRequirementKey(text: string): RequirementRef | null {
  const trimmed = text.trim();
  return parseRequirementTag(trimmed.startsWith("@req:") ? trimmed : `@req:${trimmed}`);
}

export function requirementKey(ref: RequirementRef): string {
  return `${ref.docId}:${ref.itemId}`;
}

export function priorityOf(tags: readonly string[]): string | null {
  for (const tag of tags) {
    const match = PRIORITY_TAG.exec(tag);
    if (match) return `P${match[1]}`;
  }
  return null;
}

// テスト名に埋め込んだ tag（JUnit など tag の欄を持たないレポート向け）を取り出し、tag を除いた名前を返す。
export function splitTitleTags(title: string): { title: string; tags: string[] } {
  const tags: string[] = [];
  const stripped = title.replace(TITLE_TAG, (_match, lead: string, tag: string) => {
    tags.push(tag);
    return lead;
  });
  return { title: stripped.replace(/\s+/g, " ").trim(), tags };
}

export function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareInFixedLocale);
}

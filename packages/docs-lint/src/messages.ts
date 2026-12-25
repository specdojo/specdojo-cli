import { readFileSync } from "node:fs";
import { join } from "node:path";

// docs-lint は specdojo 本体に依存しないため、文言の表を自分で持つ。
const MESSAGES = {
  ja: {
    noTargets:
      "対象のファイルがありません: {patterns}（0 件で正しい場合は --allow-empty を付けます）",
    noTargetsAllowed: "対象のファイルがありません: {patterns}（--allow-empty のため合格にします）",
    activeContentNoTargets: "対象の Markdown がありません: {patterns}",
    activeContentNoParser:
      "markdown-it が見つからないため検査できません。npm install を流してください",
    activeContentWarning: "{file}:{line}: 警告: {reason}",
    activeContentSummary: "[active-content] {files} ファイル、警告 {warnings} 件",
    activeContentScript:
      "{text} は、文書サイトの組み立てか、見る人のブラウザで動きます。動かすつもりがなければ消すか、コードの書式で囲みます",
    activeContentEvent:
      "{text} のイベントの属性は、文書サイトを見る人のブラウザで動きます。動かすつもりがなければ消すか、コードの書式で囲みます",
    activeContentJavascript:
      "{text} は javascript: のリンクです。リンク先をふつうの URL に直すか、コードの書式で囲みます",
    activeContentVue:
      "{text} は、文書サイトが Vue の式として計算します。文字として見せるなら、コードの書式で囲みます",
  },
  en: {
    noTargets: "No target files matched: {patterns} (add --allow-empty if zero files is correct)",
    noTargetsAllowed: "No target files matched: {patterns} (passed because of --allow-empty)",
    activeContentNoTargets: "No Markdown files matched: {patterns}",
    activeContentNoParser: "Cannot check because markdown-it was not found. Run npm install",
    activeContentWarning: "{file}:{line}: warning: {reason}",
    activeContentSummary: "[active-content] {files} file(s), {warnings} warning(s)",
    activeContentScript:
      "{text} runs in the build of the docs site or in the browsers of its viewers. Unless you mean it to run, remove it or put it in code formatting",
    activeContentEvent:
      "The event attribute in {text} runs in the browsers of the docs site viewers. Unless you mean it to run, remove it or put it in code formatting",
    activeContentJavascript:
      "{text} is a javascript: link. Change the target to an ordinary URL, or put it in code formatting",
    activeContentVue:
      "The docs site evaluates {text} as a Vue expression. To show it as text, put it in code formatting",
  },
} as const;

type Locale = keyof typeof MESSAGES;

/** 実行場所の設定の `output_locale` を読む。設定が無い・読めないときは specdojo 本体の既定と同じ ja。 */
function outputLocale(root: string): Locale {
  try {
    const config = JSON.parse(
      readFileSync(join(root, ".specdojo/specdojo.config.json"), "utf8"),
    ) as { output_locale?: unknown } | null;
    return config?.output_locale === "en" ? "en" : "ja";
  } catch {
    return "ja";
  }
}

/** 実行場所の言語の文言を返す。`{name}` を値で置き換える。 */
export function message(
  key: keyof (typeof MESSAGES)["ja"],
  values: Record<string, string | number> = {},
): string {
  return MESSAGES[outputLocale(process.cwd())][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => String(values[name] ?? placeholder),
  );
}

export function noTargetsMessage(patterns: string[], allowEmpty: boolean): string {
  return message(allowEmpty ? "noTargetsAllowed" : "noTargets", { patterns: patterns.join(", ") });
}

import { readFileSync } from "node:fs";
import { join } from "node:path";

// docs-lint は specdojo 本体に依存しないため、文言の表を自分で持つ。
const MESSAGES = {
  ja: {
    noTargets:
      "対象のファイルがありません: {patterns}（0 件で正しい場合は --allow-empty を付けます）",
    noTargetsAllowed: "対象のファイルがありません: {patterns}（--allow-empty のため合格にします）",
  },
  en: {
    noTargets: "No target files matched: {patterns} (add --allow-empty if zero files is correct)",
    noTargetsAllowed: "No target files matched: {patterns} (passed because of --allow-empty)",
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

export function noTargetsMessage(patterns: string[], allowEmpty: boolean): string {
  const key = allowEmpty ? "noTargetsAllowed" : "noTargets";
  return MESSAGES[outputLocale(process.cwd())][key].replace("{patterns}", () =>
    patterns.join(", "),
  );
}

import { isRecord } from "../shared/catalog-render.js";
import { load } from "../shared/yaml.js";
import { cbtFail } from "./cbt/errors.js";

// `test-docs generate` の設定の種類。最上位の `kind` で分け、既存の設定を新しい意味で解釈しない。
// - `kind` なし: 旧形式（解析・生成・`--fail-on` の既定・終了コードを今のまま保つ）
// - `kind: cbt-report` と `version: 1`: CBT 向けの派生レポート
// - それ以外の `kind`・`version`: エラー（旧形式とみなさない）
export type TestDocsConfigKind = "legacy" | "cbt-report";

export const CBT_REPORT_KIND = "cbt-report";
export const CBT_REPORT_VERSION = 1;

// 読み込んだ設定（YAML の最上位）から種類を決める。`kind` があるのに読めない値ならエラー（終了コード 2）。
export function configKindOf(
  parsed: Record<string, unknown>,
  configPath: string,
): TestDocsConfigKind {
  if (parsed.kind === undefined) return "legacy";
  if (parsed.kind !== CBT_REPORT_KIND) {
    cbtFail(
      `${configPath}: kind`,
      `unknown kind ${JSON.stringify(parsed.kind)} (use ${CBT_REPORT_KIND}, or remove kind for the legacy config)`,
    );
  }
  if (parsed.version !== CBT_REPORT_VERSION) {
    cbtFail(
      `${configPath}: version`,
      `kind ${CBT_REPORT_KIND} needs version: ${CBT_REPORT_VERSION} (got ${JSON.stringify(parsed.version ?? null)})`,
    );
  }
  return "cbt-report";
}

// 設定の本文から種類を決める。YAML として読めない・最上位が mapping でないときは旧形式とし、
// 旧形式の読み手に今と同じ誤りを出させる。
export function detectConfigKind(text: string, configPath: string): TestDocsConfigKind {
  let parsed: unknown;
  try {
    parsed = load(text);
  } catch {
    return "legacy";
  }
  return isRecord(parsed) ? configKindOf(parsed, configPath) : "legacy";
}

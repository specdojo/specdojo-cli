import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { globFilesSync } from "../../../packages/docs-lint/src/glob-files.js";

// 英語の文書（docs/en と README.md）に、訳し残した日本語がないことを確かめる（PJR-AW40）。
// わざと日本語を書く行は、行の一部と理由をここに書く。使われなくなった項目は落とす。
// ファイルの全体を外すのは、日本語を例として並べることが目的の文書だけにする。

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;

interface Allowed {
  file: string;
  /** 日本語を残してよい行に含まれる文字列。省くとファイルの全体。 */
  lines?: string[];
  reason: string;
}

const SPECDOJO = "docs/en/specdojo";

const ALLOWED: Allowed[] = [
  {
    file: `${SPECDOJO}/standards/translation-standard.md`,
    reason: "日本語から英語への訳し方の標準で、原文の例を並べている",
  },
  {
    file: "README.md",
    lines: ["[日本語](", "| Kata (型)", "| Waza (技)", "| Ryu (流)"],
    reason: "日本語版へのリンクと、道場の言葉の元の漢字",
  },
  {
    file: `${SPECDOJO}/philosophy/specdojo-philosophy.md`,
    lines: [
      "`継続的仕様工学` is its Japanese name",
      "- Japanese: `継続的仕様工学",
      "`シー・スペック・イー`",
    ],
    reason: "分野の日本語の正式名・定義・読み方そのものを示している",
  },
  {
    file: `${SPECDOJO}/guides/plan-result-lifecycle-guide.md`,
    lines: ["the label is `共通規約`", "`[共通規約 sha256:"],
    reason: "`output_locale` が `ja` の plan と、旧形式の plan にある目印の文字列",
  },
  {
    file: `${SPECDOJO}/references/command-reference-deliverables.md`,
    lines: [
      "| Sections ",
      "| Columns of the population table",
      "| Values of “Treatment”",
      "| Values of “Items”",
      "| Columns of the contract list",
      "| Values of “Own or counterpart”",
      "| Values of “Layer”",
      "| Fixed stages",
      "| Columns of the journeys table",
    ],
    reason: "契約一覧で使える日本語と英語の語の対応表",
  },
  {
    file: `${SPECDOJO}/references/command-reference-exec.md`,
    lines: ["`（PJR-XXXX・PJR-YYYY）のうち`"],
    reason: "CLI が読み取る日本語の書式の説明",
  },
  {
    file: `${SPECDOJO}/references/command-reference-grade.md`,
    lines: ["`、。！？：；`"],
    reason: "見出しの比較のときに CLI が無視する全角の記号の一覧",
  },
  {
    file: `${SPECDOJO}/references/command-reference-grade.md`,
    lines: ["section of the Japanese rulebook"],
    reason: "CLI が日本語の rulebook の本文要件の表から読み取る章名と列名",
  },
  {
    file: `${SPECDOJO}/rulebooks/opr-rulebook.md`,
    lines: ["`運用手順.md`"],
    reason: "日本語のファイル名を使うときの例",
  },
  {
    file: `${SPECDOJO}/rulebooks/prj-comparison-of-alternatives-rulebook.md`,
    lines: ["`代替案比較.md`"],
    reason: "日本語のファイル名を使うときの名前",
  },
  {
    file: `${SPECDOJO}/rulebooks/prj-overview-rulebook.md`,
    lines: ["`プロジェクト概要.md`"],
    reason: "日本語のファイル名を使うときの名前",
  },
  {
    file: `${SPECDOJO}/rulebooks/prj-success-criteria-and-acceptance-criteria-rulebook.md`,
    lines: ["`成功基準と受入条件.md`"],
    reason: "日本語のファイル名を使うときの名前",
  },
  {
    file: `${SPECDOJO}/standards/document-metadata-standard.md`,
    lines: ["`〜` for a range", "`〜を推奨する`"],
    reason: "日本語の文書だけに当てはまる書き方の規則の説明",
  },
  {
    file: `${SPECDOJO}/standards/standard-authoring-standard.md`,
    lines: ["(e.g. in Japanese, write a required rule as"],
    reason: "日本語の文書での規則の強さの書き分けの例",
  },
  {
    file: `${SPECDOJO}/standards/id-and-file-naming-standard.md`,
    lines: [
      "`プロジェクト概要.md`",
      "`-共通`",
      "`移行計画.md`",
      "`移行テスト計画.md`",
      "`移行テスト計画-カットオーバーリハーサル.md`",
      "`業務データ辞書-共通.md`",
    ],
    reason: "日本語のファイル名の付け方の例",
  },
  {
    file: `${SPECDOJO}/standards/id-and-file-naming-standard.md`,
    lines: [
      "**入口（全体）**",
      "**共通**",
      "**ルール**",
      "**ガイド**",
      "**リファレンス**",
      "**考え方**",
      "need (要求)",
      "**定義**",
      "**制約**",
      "**受入条件**",
    ],
    reason: "英語の語と日本語の語の対応表",
  },
];

describe("English documents", () => {
  it("contain Japanese only where it is allowed for a stated reason", () => {
    const files = [
      "README.md",
      ...globFilesSync("docs/en/**/*.{md,yaml,yml}", { ignore: ["**/generated/**"] }),
      // docs/en/translated-from.yaml は利用者へ配らない版の一覧で、保守する人への説明を日本語で書く。
    ].filter((file) => file !== "docs/en/translated-from.yaml");
    const unused = new Set(
      ALLOWED.flatMap(({ file, lines = [""] }) => lines.map((line) => `${file}: ${line}`)),
    );
    const remaining: string[] = [];

    for (const file of files) {
      const rules = ALLOWED.filter((entry) => entry.file === file);
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((text, index) => {
          if (!JAPANESE_RE.test(text)) return;
          const matched = rules
            .flatMap(({ lines = [""] }) => lines)
            .filter((line) => text.includes(line));
          for (const line of matched) unused.delete(`${file}: ${line}`);
          if (matched.length === 0) remaining.push(`${file}:${index + 1}: ${text.trim()}`);
        });
    }

    expect(files.length).toBeGreaterThan(100);
    expect(remaining).toEqual([]);
    expect([...unused]).toEqual([]);
  });
});

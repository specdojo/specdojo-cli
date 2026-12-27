// VitePress サイドバーの固定データ（手動メニュー構成・表示名・表示順）を集約する。
// 変換ロジック（transformSidebar 等）は config.mts 側に置く。
// 型のメニュー（ルール・レシピ・サンプル・テンプレート）は sidebar-kata.ts が型の文書から組み立てる。
// 型の分類・並び・表示名の上書きは sidebar-kata-config.ts に書く（PJR-C8J8）。
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { buildKataMenus } from "./sidebar-kata.js";
import { kataMenuConfig } from "./sidebar-kata-config.js";

export type SidebarItem = {
  text?: string;
  link?: string;
  collapsed?: boolean;
  items?: SidebarItem[];
};

const specdojoLink = (dir: string, id: string) => `/ja/specdojo/${dir}/${id}`;
const guide = (text: string, id: string): SidebarItem => ({
  text,
  link: specdojoLink("guides", id),
});
const reference = (text: string, id: string): SidebarItem => ({
  text,
  link: specdojoLink("references", id),
});
const standard = (text: string, id: string): SidebarItem => ({
  text,
  link: specdojoLink("standards", id),
});
const philosophy = (text: string, id: string): SidebarItem => ({
  text,
  link: specdojoLink("philosophy", id),
});
const sample = (text: string, id: string): SidebarItem => ({
  text,
  link: specdojoLink("samples", id),
});
const group = (text: string, items: SidebarItem[], collapsed = true): SidebarItem => ({
  text,
  collapsed,
  items,
});

// 通しの例の sample は、型ごとの場所から外して「サンプル」の先頭の群にまとめる。
const SCENARIO_SAMPLE_PREFIXES = ["kinuya-accounting-"];
const isScenarioSample = (item: SidebarItem): boolean =>
  SCENARIO_SAMPLE_PREFIXES.some((prefix) => item.link?.includes(`/samples/${prefix}`) ?? false);
const withoutScenarioSamples = (items: SidebarItem[]): SidebarItem[] =>
  items.flatMap((item) => {
    if (isScenarioSample(item)) return [];
    if (!item.items) return [item];
    const children = withoutScenarioSamples(item.items);
    return children.length || item.link ? [{ ...item, items: children }] : [];
  });
const scenarioSamples = (): SidebarItem[] => [
  group("通しの例: きぬやの会計", [
    sample("事実の台帳", "kinuya-accounting-prj-fact-ledger-sample"),
    sample("概要", "kinuya-accounting-prj-overview-sample"),
    sample("スコープ", "kinuya-accounting-prj-scope-sample"),
    sample(
      "成功基準と受入条件",
      "kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample",
    ),
    sample("CDFD（全体概要）", "kinuya-accounting-cdfd-overview-sample"),
    sample("CDFD（橋渡し）", "kinuya-accounting-cdfd-bridge-sample"),
    group("月次の仕訳ファイル", [
      sample("業務ルール（仕訳への変換）", "kinuya-accounting-br-journal-mapping-sample"),
      sample(
        "業務ルール（取り込みに含める仕訳）",
        "kinuya-accounting-br-monthly-import-content-sample",
      ),
      sample("業務プロセス", "kinuya-accounting-bps-monthly-journal-file-sample"),
      sample("業務イベント", "kinuya-accounting-bes-journal-file-issued-sample"),
    ]),
    group("取り込みの照合", [
      sample("業務プロセス", "kinuya-accounting-bps-import-reconciliation-sample"),
      sample("業務イベント", "kinuya-accounting-bes-import-reconciled-sample"),
    ]),
    group("税理士への月次の確認資料", [
      sample("業務ルール", "kinuya-accounting-br-receivable-check-sample"),
      sample("業務プロセス", "kinuya-accounting-bps-advisor-report-sample"),
      sample("業務イベント", "kinuya-accounting-bes-advisor-report-sent-sample"),
    ]),
    group("帳簿の移行", [
      sample("移行計画", "kinuya-accounting-mip-index-sample"),
      sample("データ移行設計", "kinuya-accounting-dmd-opening-balance-sample"),
    ]),
    sample("業務受入条件", "kinuya-accounting-bac-sample"),
  ]),
];

// サイドバーの表示名は対象ページの H1 に揃える。guide と philosophy はグループ配下で
// 種別が自明なため接尾辞（「ガイド」「の考え方」）を落とし、reference は H1 をそのまま使う。
// クリック前後でタイトルが変わらないようにするため、H1 を変更したらここも合わせて更新する。
// rulebook / recipe / sample / template の表示名は sidebar-kata.ts が H1 から作り、
// 接尾辞（「作成ルール」など）を落として対象成果物の名称に揃える。
// specdojoDir は docs/ja/specdojo に当たるディレクトリ（文書サイトではステージング側）。
export function buildSpecdojoSidebarItems(specdojoDir: string): SidebarItem[] {
  const kata = buildKataMenus(specdojoDir, kataMenuConfig);
  return [
    {
      text: "ガイド",
      collapsed: false,
      items: [
        group(
          "はじめに",
          [
            guide("全体概要", "specdojo-overview-guide"),
            guide("環境の準備", "environment-setup-guide"),
            guide("Quick Start", "quick-start-guide"),
            guide("ユースケース別", "use-case-guide"),
            guide("シビックテック入門", "civic-tech-starter-guide"),
            guide("ドキュメント構成", "docs-structure-guide"),
          ],
          false,
        ),
        group(
          "型で作る",
          [
            guide("型の構成", "practice-system-composition-guide"),
            guide("型の活用", "kata-guide"),
            guide("文書の一式を作る", "document-set-guide"),
            guide("レビュー", "review-guide"),
          ],
          false,
        ),
        group("流を選ぶ", [guide("流（進め方）", "ryu-guide")], false),
        group(
          "技で回す",
          [
            guide("技の全体", "waza-guide"),
            group("オーケストレーター", [
              guide("オーケストレーター運用", "orchestrator-operation-guide"),
              guide("skill の活用", "orchestrator-skill-guide"),
              // experimental の機能は、command-reference の安定度の区分に合わせて表示名へ付ける。
              guide("統括オーケストレーター設計（experimental）", "coordinator-orchestrator-guide"),
            ]),
            group("登録簿", [
              guide("登録簿運用", "register-operation-guide"),
              guide("プロジェクト移行", "project-move-guide"),
              guide("記録のイベントの版と移行", "record-event-versioning-guide"),
            ]),
            group("exec", [
              guide("exec運用", "exec-operation-guide"),
              guide("成果物・型の作成", "deliverable-authoring-guide"),
              guide("exec結果の判定・再開", "exec-outcome-guide"),
              guide("実行の見張り", "exec-watch-guide"),
              guide("exec設定", "exec-config-guide"),
              guide("plan/resultライフサイクル", "plan-result-lifecycle-guide"),
              guide("exec worktree運用", "exec-worktree-guide"),
              guide("複数リポジトリの運用", "multi-repository-guide"),
              guide("ブランチワークフロー", "branch-workflow-guide"),
            ]),
            group("Schedule設計・実行", [
              guide("トラック設計", "track-design-guide"),
              guide("Schedule設計", "schedule-design-guide"),
              guide("Schedule実行運用", "schedule-operation-guide"),
            ]),
            group("定期実行・常時稼働", [
              guide("routine運用", "routine-operation-guide"),
              guide("順次実行 Job の例", "job-sequence-guide"),
              guide("常時稼働ホスト運用", "remote-host-development-guide"),
            ]),
          ],
          false,
        ),
        group("付録", [
          guide("ドキュメント編集", "docs-editing-guide"),
          group("旧（deprecated）", [
            guide("v0.3.0 移行", "release-v0-3-0-migration-guide"),
            guide("Timeline から epic への移行", "timeline-design-guide"),
          ]),
        ]),
      ],
    },
    {
      text: "リファレンス",
      collapsed: false,
      items: [
        reference("オーケストレーターの skill リファレンス", "skill-reference"),
        reference("成果物リファレンス", "deliverables-reference"),
        reference("approach リファレンス", "approach-reference"),
        reference("ディレクトリレイアウトリファレンス", "directory-layout-reference"),
        reference("SpecDojo設定リファレンス", "specdojo-config-reference"),
        reference("CLIコマンドリファレンス", "command-reference"),
        reference("CLIコマンドリファレンス（導入と設定）", "command-reference-setup"),
        reference("CLIコマンドリファレンス（成果物と計画）", "command-reference-deliverables"),
        reference("CLIコマンドリファレンス（register）", "command-reference-register"),
        reference("CLIコマンドリファレンス（exec）", "command-reference-exec"),
        reference("CLIコマンドリファレンス（grade）", "command-reference-grade"),
        reference(
          "CLIコマンドリファレンス（オーケストレーター）",
          "command-reference-orchestrator",
        ),
      ],
    },
    {
      // 規約の前提となる考え方。一度読めば足りるため、実務で引く guide / reference の後ろへ置く。
      text: "考え方",
      collapsed: true,
      items: [
        philosophy("SpecDojo", "specdojo-philosophy"),
        philosophy("要求から実装まで", "needs-to-implementation-philosophy"),
      ],
    },
    { text: "レシピ", collapsed: true, items: kata.recipes },
    {
      text: "サンプル",
      collapsed: true,
      items: [...scenarioSamples(), ...withoutScenarioSamples(kata.samples)],
    },
    { text: "テンプレート", collapsed: true, items: kata.templates },
    {
      text: "標準",
      collapsed: true,
      items: [
        standard("ドキュメントID・ファイル命名", "id-and-file-naming-standard"),
        standard("ドキュメントメタ情報", "document-metadata-standard"),
        standard("Gitブランチ運用", "git-branching-standard"),
        standard("ルールブック記述", "rulebook-authoring-standard"),
        standard("レシピ記述", "recipe-authoring-standard"),
        standard("サンプル記述", "sample-authoring-standard"),
        standard("テンプレート記述", "template-authoring-standard"),
        standard("ガイド記述", "guide-authoring-standard"),
        standard("リファレンス記述", "reference-authoring-standard"),
        standard("標準記述", "standard-authoring-standard"),
        standard("考え方記述", "philosophy-authoring-standard"),
        standard("Schema版管理", "schema-versioning-standard"),
        standard("Job定義", "job-definition-standard"),
        standard("Human Finalize実行", "exec-human-finalize-standard"),
        standard("人・組織定義", "people-and-organization-definition-standard"),
        group("旧（deprecated）", [standard("テスト文書スコープ", "test-document-scope-standard")]),
      ],
    },
    { text: "ルール", collapsed: true, items: kata.rulebooks },
  ];
}

// 英語のメニューに出す区画と群の名前。区画と群は日本語のメニューと同じ並びにするため、
// 日本語の表示名から引く。日本語のメニューに群を足したら、ここにも英語の名前を足す。
const ENGLISH_SECTION_TEXT: Record<string, string> = {
  ガイド: "Guides",
  リファレンス: "References",
  考え方: "Philosophy",
  標準: "Standards",
};
const ENGLISH_GROUP_TEXT: Record<string, string> = {
  はじめに: "Getting started",
  型で作る: "Create with kata",
  流を選ぶ: "Choose a ryu",
  技で回す: "Run with waza",
  オーケストレーター: "Orchestrator",
  登録簿: "Register",
  exec: "exec",
  "Schedule設計・実行": "Schedule design and execution",
  "定期実行・常時稼働": "Scheduled and always-on operation",
  付録: "Appendix",
  "旧（deprecated）": "Old (deprecated)",
};
const JA_SPECDOJO_PREFIX = "/ja/specdojo/";
const EXPERIMENTAL_MARK = "（experimental）";

// 区画で種別が分かる guide・philosophy・standard は、日本語のメニューと同じく接尾辞を落とす。
const readEnglishMenuText = (file: string): string | undefined => {
  if (!existsSync(file)) return undefined;
  const body = readFileSync(file, "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const title = body.match(/^# (.+)$/m)?.[1].trim();
  return title?.replace(/ (?:Guide|Philosophy|Standard)$/, "");
};

// 英語のサイトの SpecDojo のメニューを、日本語のメニューの並びから組み立てる。表示名は英語版の
// H1 から作る。英語版の無いページは、リンク切れにならないよう出さない。
// 型の文書（ルール・レシピ・サンプル・テンプレート）は載せない。成果物リファレンスから辿る。
export function buildEnglishSpecdojoSidebarItems(
  jaItems: SidebarItem[],
  englishSpecdojoDir: string,
): SidebarItem[] {
  const toEnglish = (items: SidebarItem[]): SidebarItem[] =>
    items.flatMap((item): SidebarItem[] => {
      if (item.items) {
        const children = toEnglish(item.items);
        const name = item.text ?? "";
        return children.length > 0
          ? [{ ...item, text: ENGLISH_GROUP_TEXT[name] ?? name, items: children }]
          : [];
      }
      if (!item.link?.startsWith(JA_SPECDOJO_PREFIX)) return [];
      const relative = item.link.slice(JA_SPECDOJO_PREFIX.length);
      const text = readEnglishMenuText(path.join(englishSpecdojoDir, `${relative}.md`));
      if (!text) return [];
      const mark = item.text?.includes(EXPERIMENTAL_MARK) ? " (experimental)" : "";
      return [{ text: `${text}${mark}`, link: `/en/specdojo/${relative}` }];
    });

  return jaItems.flatMap((section): SidebarItem[] => {
    const text = ENGLISH_SECTION_TEXT[section.text ?? ""];
    if (!text) return [];
    const items = toEnglish(section.items ?? []);
    return items.length > 0 ? [{ ...section, text, items }] : [];
  });
}

export const PROJECTS_SEGMENT_TEXT: Record<string, string> = {
  projects: "プロジェクト",
  "010-deliverables-catalog": "成果物カタログ",
  "020-project-definition": "プロジェクト定義",
  "030-project-management": "プロジェクトマネジメント",
  "040-product-change": "プロダクト変更",
  controls: "管理台帳・管理ビュー",
  "project-register": "プロジェクト登録簿",
  reporting: "レポート",
  "progress-reports": "進捗報告",
  "meeting-minutes": "議事録",
  execution: "実行管理",
  exec: "実行ワークスペース",
  events: "イベントログ",
  plans: "実行プラン",
  results: "実行結果",
  generated: "生成物",
  reviews: "レビュー",
  schedule: "スケジュール",
  routines: "ルーチン",
  "010-as-is": "現状定義",
  "010-business-specifications": "業務仕様",
  "020-impact-analysis": "影響調査",
  "050-impact-analysis": "影響調査",
  "030-traceability": "トレーサビリティ",
  "040-migration": "移行",
  // 非推奨化した成果物ファイルの置き場所（id-and-file-naming-standard.md 9.1）。
  trash: "廃止済み",
};

export const PROJECTS_FILE_TEXT: Record<string, string> = {
  index: "一覧",
  "task-catalog": "タスクカタログ",
};

// docs/ja/product 配下のディレクトリ名 → サイドバー表示名（日本語化）。
export const PRODUCT_SEGMENT_TEXT: Record<string, string> = {
  product: "プロダクト",
  "010-business-specs": "業務仕様",
  "010-data-flow": "概念データフロー",
  "030-architecture": "アーキテクチャ",
  "020-infrastructure": "インフラ・技術選定",
  "040-system-design": "システム設計",
  // 非推奨化した成果物ファイルの置き場所（id-and-file-naming-standard.md 9.1）。
  trash: "廃止済み",
};

// docs/ja/product 配下の既知ファイルのメニュー表示（PROJECTS_FILE_MENU と同じ仕組み）。
// text: 全ファイル共通の「概念データフロー図（...）: SpecDojo」という H1 は冗長なため、
// 固定の短い表示名（H1 より優先）にする。
// order: cdfd-overview を先頭、続けて系統別の詳細（register 系・schedule 系・routine 系）を並べる（PJR-SJQC）。
// 廃止済み（trash）の旧文書は、旧体系ごとにまとめて後ろへ並べる。
export const PRODUCT_FILE_MENU: Record<string, { text: string; order?: number }> = {
  "cdfd-overview": { text: "全体概要", order: 0 },
  "cdfd-uc-register": { text: "register 系", order: 1 },
  "cdfd-uc-schedule": { text: "schedule 系", order: 2 },
  "cdfd-uc-routine": { text: "routine 系", order: 3 },
  // 廃止済み（PJR-SJQC）。プロセスグループ別 CDFD と、cdfd-uc-schedule に引き継いだ旧ユースケース別 CDFD。
  "cdfd-onboarding": { text: "（旧）Onboarding（P-01）", order: 200 },
  "cdfd-plan": { text: "（旧）Plan（P-02〜P-06）", order: 210 },
  "cdfd-do": { text: "（旧）Do（P-07）", order: 220 },
  "cdfd-check": { text: "（旧）Check（P-08〜P-10）", order: 230 },
  "cdfd-action": { text: "（旧）Action（P-11〜P-13）", order: 240 },
  "cdfd-orchestrator": { text: "（旧）Orchestrator（P-14）", order: 250 },
  "cdfd-uc-deliverable": { text: "（旧）成果物の作成から完了まで", order: 260 },
  "cdfd-init": { text: "初期セットアップ（P-01）", order: 10 },
  "cdfd-register-lifecycle": { text: "登録簿ライフサイクル（P-02）", order: 20 },
  "cdfd-catalog-planning": { text: "計画展開（P-03）", order: 30 },
  "cdfd-task-execution": { text: "タスク実行（P-04）", order: 40 },
  "cdfd-routine": { text: "定期処理（P-05）", order: 50 },
  "cdfd-multi-project": { text: "並行処理（P-06）", order: 60 },
  "cdfd-agent-config-operation": { text: "構成変更（P-07）", order: 70 },
  "cdfd-derived-content": { text: "派生生成（P-08）", order: 80 },
  "cdfd-reporting": { text: "報告（P-09）", order: 90 },
  "cdfd-deprecation": { text: "非推奨化・保管（P-10）", order: 100 },
  // 廃止済み（id-and-file-naming-standard.md 9.2 経路B）。cdfd-register-lifecycle の後継に
  // 移行済みだが、Schedule の過去タスクID参照整合性のためファイルは維持する。
  "cdfd-register-operation": { text: "登録簿運用（廃止・旧版）", order: 999 },
};

// プロジェクト配下の既知ファイルのメニュー表示（標準成果物と生成ビュー）。
// text: H1 の「タイトル: <プロジェクト名>」形式や英語 H1 より短い固定表示名（H1 より優先）。
// order: 同一ディレクトリ内での表示順。ファイル名順ではなく作成順・検討順
// （track-design-guide）や参照頻度に合わせる。未登録ファイルはファイル名順で後続に並ぶ。
// order を省略したファイルは既定の並び（README は先頭）に従う。
export const PROJECTS_FILE_MENU: Record<string, { text: string; order?: number }> = {
  README: { text: "概要" },
  // 010-deliverables-catalog
  "dct-index": { text: "成果物カタログの索引", order: 10 },
  "dct-project-definition": { text: "成果物カタログ（プロジェクト定義）", order: 20 },
  "dct-project-management": { text: "成果物カタログ（プロジェクトマネジメント）", order: 30 },
  "dct-planning": { text: "成果物カタログ（計画）", order: 40 },
  // 020-project-definition
  "prj-fact-ledger": { text: "事実の台帳", order: 5 },
  "prj-overview": { text: "プロジェクト概要", order: 10 },
  "prj-stakeholder-register": { text: "ステークホルダー登録簿", order: 20 },
  "prj-charter": { text: "プロジェクト憲章", order: 30 },
  "prj-scope": { text: "プロジェクトスコープ", order: 40 },
  "prj-success-criteria-and-acceptance-criteria": { text: "成功基準と受入条件", order: 50 },
  "prj-issues-and-approach": { text: "課題と解決アプローチ", order: 60 },
  "prj-assumptions-constraints-dependencies": { text: "前提・制約・依存関係", order: 70 },
  "prj-comparison-of-alternatives": { text: "代替案の比較", order: 80 },
  // 030-project-management（管理計画 → 組織体制の順。同一ディレクトリなので通し番号）
  "pm-plan": { text: "プロジェクト管理計画", order: 10 },
  "pm-communication-plan": { text: "コミュニケーション計画", order: 20 },
  "pm-quality-management-plan": { text: "品質管理計画", order: 30 },
  "pm-review-viewpoints": { text: "レビュー観点", order: 40 },
  "pm-organization": { text: "組織とロールの定義", order: 50 },
  "pm-roles": { text: "ロール定義", order: 60 },
  "pm-members": { text: "メンバー定義", order: 70 },
  "pm-raci": { text: "組織体制とRACI", order: 80 },
  // controls
  "pjr-index": { text: "プロジェクト登録台帳", order: 10 },
  "pjr-views-by-status": { text: "台帳ビュー（状態別）", order: 11 },
  "pjr-views-by-priority": { text: "台帳ビュー（優先度別）", order: 12 },
  "pjr-views-by-owner": { text: "台帳ビュー（担当者別）", order: 13 },
  "pm-risk-register": { text: "リスク登録簿", order: 10 },
  "pm-issue-log": { text: "課題ログ", order: 20 },
  "pm-change-request-log": { text: "変更要求ログ", order: 30 },
  "pm-decision-log": { text: "意思決定ログ", order: 40 },
  // execution / generated（進捗ビュー）
  ready: { text: "着手可能タスク", order: 10 },
  timeline: { text: "タイムライン", order: 20 },
  "critical-path": { text: "クリティカルパス", order: 30 },
  cpm: { text: "クリティカルパス分析", order: 40 },
  "schedule-diff": { text: "スケジュール差分", order: 50 },
  dashboard: { text: "ダッシュボード", order: 60 },
  // 実行プラン・実行結果はサイドバーに載せず、この一覧から辿る。
  "exec-records": { text: "実行記録一覧", order: 70 },
};

// グループ（リンクなし）の表示順。メニュー表示名（変換後）をキーにする。
// 既定では同一階層の先頭に並ぶため、後ろへ動かしたいグループのみ登録する。
// プロジェクト直下の横断ディレクトリ（台帳・スケジュール・実行状態）は、
// 番号付きの成果物ツリー（成果物カタログ〜プロダクト変更）の後ろに運用順で並べる。
// 実行プラン・実行結果は大量の項目を含むため、進捗ビューの後ろに置く。
export const PROJECTS_GROUP_ORDER: Record<string, number> = {
  // 非推奨化した文書（trash）は現行の文書の後ろに置く。
  廃止済み: 900,
  "管理台帳・管理ビュー": 10,
  スケジュール: 20,
  ルーチン: 30,
  実行管理: 40,
  レポート: 50,
  実行プラン: 90,
  実行結果: 95,
};

// グループ化せず、子を親と同一階層へ展開するグループ（メニュー表示名）。
// 「生成物」（generated フォルダ）は一覧性のため、「実行ワークスペース」（exec フォルダ）は
// VitePress サイドバーの描画深さ上限を超えて実行プラン・実行結果が表示されなくなるのを防ぐため。
export const FLATTENED_GROUP_TEXTS = new Set(["生成物", "実行ワークスペース"]);

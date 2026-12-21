// テストのレポートから生成するテストの文書（`<level>-<term>`）とトレースの表の型。

export type TestResult = "passed" | "failed" | "skipped" | "flaky" | "not-run";
export type TestState = "active" | "skip" | "fixme" | "todo";
export type ReportFormat = "playwright" | "junit";

// レポートから取り出した 1 件の自動化したテスト。
export interface TestRecord {
  // テストコードのパス（リポジトリルートからの相対、`/` 区切り）。
  file: string;
  // 最上位の describe からテスト名までの並び（テスト名を含む）。
  titlePath: string[];
  title: string;
  // 最上位の describe。describe の外にあるテストは null。
  describe: string | null;
  line: number | null;
  // レポート内での出現順。line が無いレポートの並びに使う。
  order: number;
  // 先頭に `@` を付けて正規化した tag と annotation。
  tags: string[];
  state: TestState;
  stateReason: string | null;
  result: TestResult;
}

export interface ReportSource {
  path: string;
  format: ReportFormat;
  // レポートのファイルパスの前に足す接頭辞（Playwright の testDir からの相対パスを補う）。
  pathPrefix: string;
}

export interface RequirementSource {
  path: string;
  // tag に書く要求文書 ID の上書き。省くと frontmatter の id の名前空間を除いた部分。
  id: string | null;
  itemPattern: string | null;
  // false のとき、存在は認めるが母集団に入れない（母集団外の参照として扱う）。
  population: boolean;
  // 母集団に入れる項目 ID。省くと文書の全項目。ほかの項目は母集団外として扱う。
  items: string[] | null;
}

export interface RequirementItem {
  docId: string;
  itemId: string;
  summary: string;
  population: boolean;
}

export interface RequirementDocument {
  docId: string;
  // frontmatter の id（`relations.verifies` に書く完全な doc id）。
  fullId: string;
  path: string;
  population: boolean;
  items: RequirementItem[];
}

export interface RequirementRef {
  docId: string;
  itemId: string;
}

export interface TargetConfig {
  term: string;
  id: string;
  title: string;
  // 対象の表の行のうち先頭列以外を「項目 / 内容」として写す。
  overview: Array<[string, string]>;
  requirements: RequirementRef[];
  testPaths: string[];
  // 対象の表の根拠仕様など、`based_on` に足す doc id。
  basedOn: string[];
}

export interface CatalogConfig {
  level: string;
  // 要求の項目単位で結ぶ段（受入・総合）か。
  traceable: boolean;
  outDir: string;
  basedOn: string[];
  indexPath: string | null;
  reports: ReportSource[];
  context: Array<[string, string]>;
  targets: TargetConfig[];
}

export interface TraceConfig {
  out: string;
  id: string;
  // 省くと null（書き出す文書の言語の、既定の題名にする）。
  title: string | null;
  basedOn: string[];
  levels: string[];
  context: Array<[string, string]>;
}

export interface TestDocsConfig {
  configPath: string;
  requirements: RequirementSource[];
  catalogs: CatalogConfig[];
  trace: TraceConfig | null;
}

// 自動化しないテストのケース（手で書く表）の 1 行。
export interface ManualCase {
  caseId: string;
  requirements: string[];
  priority: string | null;
  result: "passed" | "failed" | "not-performed" | "pending" | "unknown";
}

export type FindingKind =
  | "unknown-id"
  | "untested"
  | "out-of-population"
  | "unassigned-in-term"
  | "missing-in-term"
  | "unmapped-test";

export interface Finding {
  kind: FindingKind;
  message: string;
  // 生成する文書に書く、該当するテストや要求項目（Markdown）。
  detail: string;
  // 出力の文書（または設定）のパス。
  location: string;
}

// CBT 向けの派生レポート（`kind: cbt-report`）の入力の型。設計は PJR-6FRM の対応結果を正本とする。

import type { LabelText } from "../messages/index.js";
import type { RequirementSource } from "../types.js";

export type SuiteEvidence = "tests" | "external";

export interface CbtSuite {
  name: string;
  // 契約一覧の「段」の括弧の前と合わせる。
  stage: string;
  // 契約一覧の「段」の括弧の中と合わせる。括弧がなければ null。
  frequency: string | null;
  environments: string[];
  // 実行の記録を読むディレクトリ。`evidence: external` と `in_scope: false` では省ける。
  runs: string | null;
  // false のとき、この run では流さない（行は「この run の対象外」とし、合格に数えない）。
  inScope: boolean;
  // `external` のとき、テストでなく型検査などの別の検査で確かめる（「別の検査」とし、合格に数えない）。
  evidence: SuiteEvidence;
}

// CBT 向けの要求文書。母集団は契約一覧の「検査の母集団の表」を正本とするため、
// 旧形式の `population`・`items` は持たない（K-08）。
export type CbtRequirementSource = Pick<RequirementSource, "path" | "id" | "itemPattern">;

export interface CbtReportConfig {
  configPath: string;
  contracts: string;
  smoke: string | null;
  // 正本の文書 ID が存在するかを調べる範囲（ファイルかディレクトリ）。
  documents: string[];
  requirements: CbtRequirementSource[];
  // 全テストの範囲（glob）。収集一覧に現れないファイルを見つけるために使う。
  testFiles: string[];
  inventories: string[];
  suites: CbtSuite[];
  // 人が行うテストの記録の置き場（K-01）。契約一覧の置き場がこの下にある行は、記録のファイルを
  // 対応するテストとする。なければ null。
  manualRecords: string | null;
  // 内部の部品のテストの置き場（照合の外、K-07）。なければ null。
  internalTests: string | null;
  outDir: string;
}

// 表から読んだ値の出どころ（直す場所を示すため）。
export interface SourceLocation {
  path: string;
  line: number;
}

// 契約一覧に書ける値。文書に書かれた言語のまま持ち、JSON にもそのまま残す。
export const CONTRACT_SIDES = ["side.own", "side.counterpart"] as const;
export type ContractSide = LabelText<(typeof CONTRACT_SIDES)[number]>;

export const CONTRACT_LAYERS = [
  "layer.syntax",
  "layer.behavior",
  "layer.synchronization",
  "layer.quality",
] as const;
export type ContractLayer = LabelText<(typeof CONTRACT_LAYERS)[number]>;

export type PlacementKind = "directory" | "path";

export interface TestPlacement {
  // 先頭の `./` を除いた置き場。
  path: string;
  // `directory` は末尾が `/`。`path` はファイルか同名のディレクトリ。
  kind: PlacementKind;
}

export interface ContractSource {
  // wikilink の ID、なければ先頭のコードスパン。未確定で文書もなければ null。
  document: string | null;
  // 文書を除いた残り（見出し・要件の ID・操作など）。Markdown のまま。
  location: string;
  // `_UNDECIDED_` を含む行。
  undecided: boolean;
}

export interface ContractRow {
  // 契約一覧の文書 ID（frontmatter の `specdojo.id`）。
  documentId: string;
  // H3 の見出し（接点）。
  interface: string;
  // 「契約」のセル（Markdown のまま）と、照合に使う名前（バッククォートを外し、空白を 1 つにそろえる）。
  contract: string;
  contractKey: string;
  side: ContractSide;
  layer: ContractLayer;
  source: ContractSource;
  verifies: string;
  stage: string;
  frequency: string | null;
  placement: TestPlacement;
  at: SourceLocation;
}

export type PopulationTreatment = "population" | "excluded";

export interface PopulationRow {
  // 要求の文書（wikilink の ID、なければコードスパン）。
  document: string;
  // 項目 ID の並び。`すべて` なら null。
  items: string[] | null;
  treatment: PopulationTreatment;
  reason: string;
  at: SourceLocation;
}

export interface ContractsDocument {
  path: string;
  documentId: string;
  // 「概要」の検査の母集団の表（K-08）。表がなければ null。
  population: PopulationRow[] | null;
  rows: ContractRow[];
  findings: CbtFinding[];
}

export interface JourneyRow {
  documentId: string;
  journey: string;
  // 「根拠の契約」のセル（Markdown のまま）。照合には使わない。
  basis: string;
  placement: TestPlacement;
  // 最上位の `describe` の名前（照合に使う形）。書かれていなければ null（`journey-name-missing`）。
  describe: string | null;
  at: SourceLocation;
}

export interface SmokeDocument {
  path: string;
  documentId: string;
  rows: JourneyRow[];
  findings: CbtFinding[];
}

// 診断の種別（PJR-6FRM「照合と診断」）。表から読めるものは段 1 の読み手が、照合で分かるものは段 3 の
// match.ts が、実行の記録とレポートで分かる `duplicate-result`・`uncollected-test`・`missing-attempt`・
// `run-error` は results.ts が出す。
// `requirement-unlisted`（母集団にも外すにもない要求の項目）は段 3 で、`missing-attempt`（後の回の記録が
// あるのに前の回の記録がない）と `run-error`（テストの外で起きた実行全体の誤り）は段 5 で足した。
export const CBT_FINDING_KINDS = [
  "unknown-source",
  "unknown-id",
  "contract-untested",
  "journey-untested",
  "unlisted-test",
  "misplaced-test",
  "ambiguous-contract",
  "journey-name-missing",
  "no-suite",
  "duplicate-test",
  "duplicate-result",
  "uncollected-file",
  "uncollected-test",
  "missing-attempt",
  "run-error",
  "requirement-untested",
  "req-tag-misplaced",
  "req-tag-mismatch",
  "out-of-population",
  "undecided-source",
  "requirement-unlisted",
] as const;

export type CbtFindingKind = (typeof CBT_FINDING_KINDS)[number];

// 既定で失敗にしない種別。ほかはすべて既定で失敗にする。
export const CBT_NON_FAILING_KINDS: readonly CbtFindingKind[] = [
  "req-tag-mismatch",
  "out-of-population",
  "undecided-source",
  "requirement-unlisted",
];

export const CBT_DEFAULT_FAIL_ON: readonly CbtFindingKind[] = CBT_FINDING_KINDS.filter(
  (kind) => !CBT_NON_FAILING_KINDS.includes(kind),
);

export interface CbtFinding {
  kind: CbtFindingKind;
  message: string;
  // 直す入力（文書の行、テストのファイルと行）。行の分からないもの（収集一覧にないファイルなど）は null。
  at: FindingLocation;
}

export interface FindingLocation {
  path: string;
  line: number | null;
}

// テストの収集一覧（道具によらない形、`specdojo-test-inventory` の版 1。値の正本は test-inventory.schema.yaml）。
export type InventoryMode = "run" | "skip" | "todo" | "fixme";

export interface InventoryTest {
  file: string;
  titlePath: string[];
  project: string | null;
  line: number | null;
  mode: InventoryMode;
  retry: number;
  tags: string[];
}

export interface TestInventory {
  path: string;
  tool: { name: string; version: string };
  commit: string;
  dirty: boolean;
  tests: InventoryTest[];
}

// 実行の記録（レポートごとに 1 つ、`specdojo-test-run` の版 1。値の正本は test-run.schema.yaml）。
export type RunReportFormat = "junit" | "playwright";

export interface TestRunRecord {
  path: string;
  suite: string;
  environment: string;
  commit: string;
  dirty: boolean;
  // 導通テストで配置した版（タグなど）。commit はそれが指す commit。ほかの段は null。
  deployedVersion: string | null;
  runId: string;
  attempt: number;
  // 分割（`2/4` など）。分けていなければ null。
  shard: { index: number; total: number } | null;
  startedAt: string;
  // `path` は、この記録のあるディレクトリからの相対パス。
  report: { path: string; format: RunReportFormat; pathPrefix: string; sha256: string };
}

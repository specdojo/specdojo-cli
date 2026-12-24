// 要求→仕様のトレース（`trc-requirements-to-specs`）の生成に使う型。

import type { RequirementItem, RequirementSource } from "../test-docs/types.js";

export interface SpecSource {
  // 仕様の文書のファイル、またはその下の `*.md` を再帰的に読むディレクトリ。
  path: string;
  // 抽出する仕様の doc id（名前空間を除いた部分）の正規表現。省くと全件。
  idPattern: string | null;
}

// 対象外とする範囲と、その理由。
export interface OutOfScope {
  target: string;
  reason: string;
}

export type SpecTraceDocumentStatus = "draft" | "ready" | "deprecated";

export interface SpecTraceConfig {
  configPath: string;
  requirements: RequirementSource[];
  specs: SpecSource[];
  out: string;
  id: string;
  title: string;
  status: SpecTraceDocumentStatus;
  // 「目的と適用範囲」に書く目的。null のときは、要求文書と仕様の範囲から定型の文を作る。
  purpose: string | null;
  outOfScope: OutOfScope[];
  basedOn: string[];
  context: Array<[string, string]>;
}

// 読み込んだ 1 件の仕様の文書。
export interface SpecDocument {
  // frontmatter の id（名前空間付きのまま）。
  fullId: string;
  // 名前空間を除いた id。表と検査の表示に使う。
  docId: string;
  path: string;
  status: string;
  satisfies: string[];
  // 本文のインラインコードに書いた `@req:<要求文書ID>:<項目ID>`（記載順、重複なし）。
  itemRefs: Array<{ docId: string; itemId: string }>;
  // 本文に残る `_UNDECIDED_`・`_TODO_` の件数。
  openMarkers: number;
}

export type SpecFindingKind =
  | "unknown-id"
  | "unsatisfied"
  | "out-of-population"
  | "undeclared-relation"
  | "document-only"
  | "unmapped-spec";

export interface SpecFinding {
  kind: SpecFindingKind;
  message: string;
  location: string;
}

// 文書に書く名前は、文の表の `status.*` に置く。
export type SatisfactionStatus = "not-started" | "partial" | "satisfied";

export interface SpecTraceRow {
  item: RequirementItem;
  specs: SpecDocument[];
  status: SatisfactionStatus;
  gaps: string[];
}

// どの母集団の要求項目にも対応しない仕様。
export interface UnmappedSpec {
  spec: SpecDocument;
  declaration: string;
  gap: string;
}

export interface SpecTraceView {
  rows: SpecTraceRow[];
  unmapped: UnmappedSpec[];
  findings: SpecFinding[];
}

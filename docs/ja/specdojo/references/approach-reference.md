---
specdojo:
  id: specdojo:approach-reference
  type: reference
  status: draft
---

# approach リファレンス

Approach Reference

流（進め方）を指定する `approach` の値を、目的別の 6 分類で一覧します。

**対象範囲**

- exec plan・schedule・register で指定できる `approach` のすべての値

**ここで引けるもの**

- 値ごとの流の名前（型の新規作成と計画の作成を除く）、参照方針と進め方、作る・見直す対象、対応するテンプレート、型と成果物の参照の向き

**詳細の参照先**

- 値の選び方、参照の共通原則、`approach` を指定しない場合の扱いは [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。
- 指定できる値の正本は [exec-common.schema.yaml](../../../specdojo/schemas/v1/exec-common.schema.yaml) の `Approach`、値ごとの具体的な手順の正本は各表の対応テンプレートです。
- plan・result の生成と、mode や execution に対応する専用テンプレートがない場合のフォールバック規則は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]]、実行手順は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

表の「対応テンプレート」にある edit / review は plan のテンプレート、result は実行記録のテンプレートです。

## 1. 成果物の作成・更新

`draft` は下書き、`fully-guided` は磨き込みを担い、`recipe-guided` / `freeform` は型をどこまで基準にするかを切り替えます。流の名前「守」「破」「離」の意味は [[specdojo:ryu-guide|流（進め方）ガイド]] の `守破離の考え方` を参照してください。

```mermaid
flowchart LR
  RB["rulebook<br/>構造・必須事項・禁止事項"]
  RC["recipe<br/>問い・組み立て方"]
  SP["sample<br/>粒度・文体・表現"]
  TP["template<br/>開始時の雛形"]
  CTX["類似成果物・<br/>プロジェクト文脈"]
  D["成果物"]

  RB -->|draft / fully-guided| D
  RC -->|draft / fully-guided / recipe-guided| D
  SP -->|draft / fully-guided| D
  TP -->|draft| D
  CTX -->|draft| D
  EXT["外部の情報（出典つき）"] -->|draft：任された範囲| D
  CTX -->|freeform| D
  EXT -->|freeform| D
```

| `approach`      | 流の名前 | 参照方針と進め方                                                                                                                                                                                                                                             | 対応テンプレート                                                                                                                |
| --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `draft`         | 下書き   | 文脈で任された範囲を調べて下書きする。型・依存成果物・`based_on`・`project_context`・個票の `入力`・カタログの `brief`・成果物内の文脈・出典つき外部情報を参照する。edit では `evidence_refs` も読む。選定値を提案として示し、出典と選定理由を result に残す | [edit](../exec-templates/xep-draft-template.md) / [result](../exec-templates/xer-human-draft-template.md)（`execution: human`） |
| `fully-guided`  | 守       | 既存成果物の磨き込み専用。宣言された rulebook / recipe / sample、`depends_on`、`based_on`、`project_context`、個票の `入力`、カタログの `brief` を参照する。edit では `evidence_refs` も読む。template は読み込まない                                        | [edit](../exec-templates/xep-fully-guided-template.md) / [review](../exec-templates/xrp-fully-guided-template.md)               |
| `recipe-guided` | 破       | recipe が示す構成・問い・観点を主基準にする。rulebook / sample / template が存在しても、構造・文体の基準にはしない。edit では `evidence_refs` も読む                                                                                                         | [edit](../exec-templates/xep-recipe-guided-template.md) / [review](../exec-templates/xrp-recipe-guided-template.md)             |
| `freeform`      | 離       | 型に頼れないため、`depends_on`、プロジェクトコンテキスト、類似成果物、出典つきの Web 情報を根拠に、カタログの `done_criteria` を満たす構成と内容を決める。参照した根拠と未決事項を result に残す                                                             | [edit](../exec-templates/xep-freeform-template.md) / [review](../exec-templates/xrp-freeform-template.md)                       |

## 2. 初期整備・実装反映・横断整理

成果物と型を一式で立ち上げる場合、既存実装から成果物を補正する場合、1 文書内の冗長さを整理する場合、複数成果物の重複を整理する場合、または採点の前に複数成果物を通して読み突き合わせる場合に使います。

```mermaid
flowchart LR
  BS["bootstrap"]
  D["成果物"]
  K["rulebook / recipe /<br/>sample / template"]
  S["scope 内の<br/>複数成果物"]
  DD["cross-deliverable-dedup<br/>正本を選択"]
  C["正本＋要約・参照"]

  BS -->|初期作成| D
  BS -->|初期作成| K
  D <-->|構造・用語・粒度を整合| K
  E["DCT evidence_refs<br/>実装エビデンス"] --> RF["retrofit<br/>一致・乖離を判定"] --> D
  S --> DD --> C
  S --> CK["cross-deliverable-check<br/>通読・突き合わせ"] --> R["根拠のある修正＋<br/>食い違いの記録"]
```

| `approach`                | 流の名前     | 参照方針と進め方                                                                                                                                                                                                                                                                                                                      | 対応テンプレート                                                                                                                        |
| ------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `bootstrap`               | 型起こし     | 作成条件から型の要否を判断し、成果物と必要な rulebook / recipe / sample / template を同じタスクで初期作成する。不要な recipe / sample / template は rulebook frontmatter へ `not-needed` と宣言する                                                                                                                                   | [edit](../exec-templates/xep-bootstrap-template.md)                                                                                     |
| `retrofit`                | 見取り       | DCT の `evidence_refs` を読み、現在動作・意図された仕様・`done_criteria` を照合して、成果物の維持・部分反映・作り直し・新設を判断する。根拠の位置づけと乖離の扱いは対応テンプレートに従う                                                                                                                                             | [edit](../exec-templates/xep-retrofit-template.md) / [review](../exec-templates/xrp-retrofit-template.md)                               |
| `condense`                | 冗長さの整理 | 1 文書内の冗長さを削る・まとめる・参照に置き換える。意味と判断に要る情報を保ち、新しい内容を足さない。磨き込みの後・review の前に置き、修正・保持の箇所と原因を result に記録する                                                                                                                                                     | [edit](../exec-templates/xep-condense-template.md) / [result](../exec-templates/xer-condense-template.md)                               |
| `cross-deliverable-dedup` | 型寄せ       | scope 内の成果物から正本を選び、他文書の重複を要約・参照へ置き換える。型は変更せず、各成果物の必須情報と追跡性を維持する                                                                                                                                                                                                              | [edit](../exec-templates/xep-cross-deliverable-dedup-template.md) / [result](../exec-templates/xer-cross-deliverable-dedup-template.md) |
| `cross-deliverable-check` | 突き合わせ   | 2 件以上の成果物を一式で通読し、事実の台帳や状態定義の条件を条件の表で 1 件ずつ下流の文書に照らしてから、種類・状態・条件・用語・業務の範囲・置き場・事実の台帳を照合する。文書を書いた agent と別の agent が行う。根拠のある食い違いは正しい側へ直し、根拠の無いものは直さず `question` 候補として残す。磨き込みの後・採点の前に置く | [edit](../exec-templates/xep-cross-deliverable-check-template.md) / [result](../exec-templates/xer-cross-deliverable-check-template.md) |

## 3. 型の新規作成

指定した種類の kata だけを新規作成します。`--target` に新しい kata ID、`--source` に読み取り専用の手本（0 件以上、繰り返し可）を指定します。指定方法の詳細は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] を参照してください。

| `approach`           | 作る対象 | 対応テンプレート                                             |
| -------------------- | -------- | ------------------------------------------------------------ |
| `rulebook-authoring` | rulebook | [edit](../exec-templates/xep-rulebook-authoring-template.md) |
| `recipe-authoring`   | recipe   | [edit](../exec-templates/xep-recipe-authoring-template.md)   |
| `sample-authoring`   | sample   | [edit](../exec-templates/xep-sample-authoring-template.md)   |
| `template-authoring` | template | [edit](../exec-templates/xep-template-authoring-template.md) |

authoring は register 専用です。Schedule の成果物単位の target では新しい kata ID と複数の手本を区別できないため、strategy profile は用意しません。

## 4. 型のメンテナンス

通常の成果物作業とは参照の向きを逆にし、成果物や review result を根拠として対象の型を見直します。手順と根拠の扱いは [[specdojo:ryu-guide|流（進め方）ガイド]] の `型メンテナンスの進め方` を参照してください。

| `approach`             | 流の名前 | 見直す対象 | 対応テンプレート                                                                                                                  |
| ---------------------- | -------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `rulebook-maintenance` | 手入れ   | rulebook   | [edit](../exec-templates/xep-rulebook-maintenance-template.md) / [review](../exec-templates/xrp-rulebook-maintenance-template.md) |
| `recipe-maintenance`   | 手入れ   | recipe     | [edit](../exec-templates/xep-recipe-maintenance-template.md) / [review](../exec-templates/xrp-recipe-maintenance-template.md)     |
| `sample-maintenance`   | 手入れ   | sample     | [edit](../exec-templates/xep-sample-maintenance-template.md) / [review](../exec-templates/xrp-sample-maintenance-template.md)     |
| `template-maintenance` | 手入れ   | template   | [edit](../exec-templates/xep-template-maintenance-template.md) / [review](../exec-templates/xrp-template-maintenance-template.md) |

## 5. human による確定

`execution: human` と組み合わせ、確認対象の `status` を `ready` へ昇格する確定プロファイルです。`ready` への昇格は human のみが行えます。

```mermaid
flowchart LR
  H["human"]
  D["成果物"]
  K["rulebook / recipe /<br/>sample / template"]
  F["finalize"]
  BF["bootstrap-finalize"]
  DR["成果物<br/>status: ready"]
  AR["成果物と型<br/>status: ready"]

  H --> F
  D --> F --> DR
  H --> BF
  D --> BF
  K --> BF --> AR
```

| `approach`           | 流の名前 | 確定対象と進め方                                                                                                               | 対応テンプレート                                                     |
| -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `finalize`           | 免許     | human が `done_criteria` を確認し、必要なら最小限の修正を加え、成果物のみを `ready` へ昇格する                                 | [result](../exec-templates/xer-human-finalize-template.md)           |
| `bootstrap-finalize` | 皆伝     | `bootstrap` と対になり、human が成果物と rulebook / recipe / sample / template をまとめて確認し、それぞれを `ready` へ昇格する | [result](../exec-templates/xer-human-bootstrap-finalize-template.md) |

## 6. 計画の作成

カタログと strategy という計画成果物を作るための進め方です。型の参照方針ではなく、既存のカタログ・Schedule を根拠に、判定から生成・検証までの手順を完了条件として plan へ展開します。`register add --approach` で指定します。

| `approach`          | 作る対象                                                      | 対応テンプレート                                            |
| ------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- |
| `catalog-planning`  | カタログ（`catalog_path` が必要）                             | [edit](../exec-templates/xep-catalog-planning-template.md)  |
| `strategy-planning` | track の strategy（`catalog_path` と `schedule_path` が必要） | [edit](../exec-templates/xep-strategy-planning-template.md) |

指定方法と plan に展開される完了条件は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]]、register での進め方は [[specdojo:deliverable-authoring-guide|成果物・型の作成ガイド]]、strategy の生成は [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照してください。

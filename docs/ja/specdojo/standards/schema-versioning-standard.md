---
specdojo:
  id: specdojo:schema-versioning-standard
  type: standard
  status: draft
---

# Schema 版管理標準

Schema Versioning Standard

`docs/specdojo/schemas/` 配下の schema の版（`v1`・`v2`）を上げる条件と、上げたときの移行の規則を定める。

## 1. 目的・適用範囲

- 対象: `docs/specdojo/schemas/v<N>/`（言語中立）と `docs/ja/specdojo/schemas/v<N>/`（言語別）の schema 一式。
- 版は schema ディレクトリ名 `v<N>`（`N` は 1 始まりの整数）だけで表す。
- 実行時 JSON の `schema_version`（`exec-evidence`・`pipeline-state` など）と、exec のイベント・登録簿の event の `v` は、そのデータ形式の版であり、本標準の版（ディレクトリ名）とは独立に管理する。イベントの `v` の上げ方は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] に従う。
- 手順は扱わない。移行の進め方は移行のお知らせ（`templates/notices/`）と `CHANGELOG.md` に書く。

## 2. 基本方針

- 利用者の既存文書・YAML を壊さないことを優先し、版は上げる必要があるときだけ上げる。
- 版を上げる単位は schema 一式（ディレクトリ）とする。
- 版を上げる変更は、`specdojo` の minor 版以上の CHANGELOG の「移行の注意」に必ず載せ、版を上げる理由と書き替えの対象を書く。

## 3. 規範本体

### 3.1. `v1` のまま行う変更（互換を保つ変更）

次の変更は `v1` のまま行う（must）。既存の文書・YAML が、変更前後のどちらの schema でも検査を通ることを条件とする。

| 変更                                                   | 判断                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| 任意キーの追加                                         | 互換。`required` に入れなければ `v1` のまま。                                                              |
| `enum` への値の追加                                    | 互換。読み手（検査・生成）が未知の値を許す場合に限る。許さない場合は `v2` に上げる（例外は表の下に示す）。 |
| `description`・`examples` の追記・修正                 | 互換。                                                                                                     |
| 制約の緩和（`pattern` を広げる、`minLength` を下げる） | 互換。                                                                                                     |
| 新しい schema ファイルの追加                           | 互換。対象の文書・YAML が新しく増えるだけで済む。                                                          |

- `enum` の例外: exec のイベントの `type` と登録簿の event の `action` への値の追加は、古い CLI が未知の値で止まる場合も `v1` のまま行う。CHANGELOG での注意は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] の `版を上げる変更と上げない変更` に従う。
- 条件の確かめ方: SpecDojo のリポジトリで、既存の文書・YAML を変えずに、schema の変更前と変更後のそれぞれで `npm run validate:schema`（YAML・JSON データ）と `npm run lint:fm`（Markdown の frontmatter と本文構成）を全件で流し、どちらも通ることを確かめる。

### 3.2. `v2` に上げる変更（互換を壊す変更）

次のいずれかに当たる変更は `v2` に上げる（must）。

- 既存の文書・YAML が検査に落ちるようになる変更。例: 必須キーの追加（既存の文書を直す移行を同じ版内で行う場合も含む）、キー名の変更・削除、型の変更、`enum` からの値の削除、制約の厳格化、`additionalProperties` を許す側から禁じる側へ変えること。
- キーの意味を変える変更（同じ値が別の意味になる）。

### 3.3. `v1` を残す期間と読み方

- `v2` を出す版の minor リリースから、少なくとも 2 つ後の minor リリースまで `v1` を同梱する（should）。
- `v2` を出した後の `v1` の schema は凍結し、互換を保つ変更を含めて中身を変えない。誤りの修正が要るときだけ CHANGELOG に理由を書いて直す。
- 読み手は、次の宣言や対応付けが指す版で検査する。移行が済むまでは `v1` を指したままにし、同梱の最新版へ自動では切り替えない。
  - YAML データファイル: 先頭の modeline（`# yaml-language-server: $schema=<相対パス>`）。modeline も検査を省く宣言もない YAML は、エラーにする。
  - Markdown: 文書の中に版を宣言する欄はない。`.remarkrc.yaml` で対象の glob に対応付けた schema の版を使う。
- `v1` を削除する版も CHANGELOG の「移行の注意」に載せ、削除前に `doctor` が `v1` の参照の残りを報告できる状態にする。

### 3.4. `$schema` の参照の書き替え

- YAML データファイルは、modeline のパスを `v1` から `v2` へ書き替える。
- Markdown は、`.remarkrc.yaml` の `schemaRules`（frontmatter）と `remark-md-content` の `schemas`（本文構成）で、移行する文書の glob を `v2` の schema へ付け替える。`schemaRules` は最初に一致した規則だけを使うため、旧文書が残る間は、限定的な `v2` の glob を先に置く。
- VS Code 用の設定（`devcontainer` の scaffold が書く `yaml.schemas`）と、`$ref` で他の schema を指す schema も同じ版へ揃える。
- SpecDojo 本体では、`src/`・`packages/docs-lint/src/`・`templates/` にある schema のパスの直書き（読み込む schema と、生成する YAML の modeline）と、`package.json` の `validate:schema:*` も対象にする。`"schemas", "v1"` のようにパスを分けて組み立てる箇所も探す。
- 利用者側の書き替えは、機械的に直せるものは配布物の `dist/migrations/` に置く移行の道具で行い、できないものは移行のお知らせの `steps` に書く。道具は利用者が自分で流す。

### 3.5. 移行のお知らせと `specdojo update`

お知らせの項目と条件の形は [notice.schema.yaml](../../../specdojo/schemas/v1/notice.schema.yaml)、表示と起票の動きは [[specdojo:command-reference|CLIコマンドリファレンス]] の `移行のお知らせ（notice）` を正本とする。

- 版を上げるときは、`templates/notices/<id>.yaml` に移行のお知らせを必ず足す（must）。
- `applies_when` には、`v1` を参照しうるファイルがあることを、置き場や名前の条件（`dir_has_files`・`files_match` など）で書く。条件はファイルの中身を判定できないため、`v1` の参照が実際に残っているかは `steps` で確かめさせる。
- `versions.min` は `v2` を同梱する版、`versions.below` は `v1` の同梱をやめる版にする。やめる版が決まるまでは `versions.below` を書かず、`v1` を同梱する間はお知らせを打ち切らない。
- `steps` は、対象と件数を確かめる手順（移行の道具は `--dry-run`）、書き替え、確認の順に書く。`verification` には移行後に通す検査（`validate:schema`・`exec validate`・lint）を書く。
- 新しい版を入れると古い版でしかできない手順が残るとき（新しい版が設定を読めなくなるなど）は、お知らせに `before_update: true` を付ける。`specdojo update` は、このお知らせが当てはまる間は新しい版を入れる前に止まり、手順を示す。
- `specdojo update` と `specdojo doctor` は該当するお知らせを示すだけで、移行の道具を実行しない。

## 4. 禁止事項

- `v2` に上げる変更を避けるために、`v1` へ「暫定の例外」を足さない（互換を壊す変更が `v1` に紛れるため）。
- 1 ファイルだけを `v2` に置くなど、schema ごとに版の上げ時をずらさない（参照の整合が崩れるため）。
- 個々の schema ファイルに別の版番号を付けない（版の表し方が 2 通りになるため）。

## 5. 運用・見直しルール

- schema を変える変更では、「`v1` のまま行う変更」と「`v2` に上げる変更」に照らして版の扱いを個票の対応結果へ書く。
- 見直しの条件: `v2` を実際に出すとき。次の未対応の事項を、その時点で確かめ直す。
- _UNDECIDED_: 次の事項は今の実装が対応しておらず、`v2` を出すまでに対応の方法を決める。
  - Markdown の文書ごとの版の宣言と、それによる schema の選択（今は glob だけで選ぶ）。
  - CLI 本体が直書きのパスで読む schema の、`v1` と `v2` の読み分け。
  - `doctor` による `v1` の参照の残りの検出。

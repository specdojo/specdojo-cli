---
specdojo:
  id: specdojo:schema-versioning-standard
  type: standard
  status: ready
---

# Schema 版管理標準

Schema Versioning Standard

`docs/specdojo/schemas/` 配下の schema の版（`v1`・`v2`）を上げる条件と、上げたときの移行の規則を定める。

## 1. 目的・適用範囲

- 対象: `docs/specdojo/schemas/v<N>/`（言語中立）と `docs/ja/specdojo/schemas/v<N>/`（言語別）の schema 一式。
- 版は schema ディレクトリ名 `v<N>`（`N` は 1 始まりの整数）だけで表す。
- 実行時 JSON の `schema_version`（`exec-evidence`・`pipeline-state` など）と、exec のイベント・登録簿の event の `v` は、そのデータ形式の版であり、本標準の版（ディレクトリ名）とは独立に管理する。イベントの `v` と、`exec-evidence`・`pipeline-state` の `schema_version` の上げ方は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] に従う。これらの版を上げても、schema が旧版の形も受け入れる間は `v1` のまま行う。
- 手順は扱わない。移行の進め方は移行のお知らせ（`templates/notices/`）と `CHANGELOG.md` に書く。

## 2. 基本方針

- 利用者の既存文書・YAML を壊さないことを優先し、版は上げる必要があるときだけ上げる。`1.0.0` を出すまでは、直し方が機械的に決まる変更に限り例外を認める。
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

次のいずれかに当たる変更は `v2` に上げる（must）。`1.0.0` を出すまでは、「1.0 を出すまでの例外」に当たるものを除く。

- 既存の文書・YAML が検査に落ちるようになる変更。例: 必須キーの追加（既存の文書を直す移行を同じ版内で行う場合も含む）、キー名の変更・削除、型の変更、`enum` からの値の削除、制約の厳格化、`additionalProperties` を許す側から禁じる側へ変えること。
- キーの意味を変える変更（同じ値が別の意味になる）。

### 3.3. 1.0 を出すまでの例外

`specdojo` の `1.0.0` を出すまでは、「`v2` に上げる変更」のうち、既存の文書・YAML が検査に落ちるようになる変更を、次をすべて満たす場合に限り `v1` のまま行ってよい（may）。

- `specdojo` の minor 版で入れる。patch 版では入れない。
- 直し方が、1 行の追記など機械的に決まる。キーの意味・名前・型を変える変更は含めない。
- CHANGELOG の「移行の注意」と移行のお知らせに、対象と直し方を書く。
- 個票の対応結果に、この例外を使う理由と、確かめた範囲で新しく落ちる文書の件数を書く。

`1.0.0` からは、この例外を使わない。

### 3.4. `v1` を残す期間と読み方

- `v2` を出す版の minor リリースから、少なくとも 2 つ後の minor リリースまで `v1` を同梱する（should）。
- `v2` を出した後の `v1` の schema は凍結し、互換を保つ変更を含めて中身を変えない。誤りの修正が要るときだけ CHANGELOG に理由を書いて直す。
- 読み手は、次の宣言や対応付けが指す版で検査する。移行が済むまでは `v1` を指したままにし、同梱の最新版へ自動では切り替えない。
  - YAML データファイル: 先頭の modeline（`# yaml-language-server: $schema=<参照>`）。`<参照>` は、言語中立の schema がリポジトリにあれば相対パス、なければ公開 URL（`https://docs.specdojo.org/schemas/v1/<name>.schema.yaml`）とする。公開 URL は、検査のときに導入済みの同じ版の schema に読み替える。modeline も検査を省く宣言もない YAML は、エラーにする。
  - Markdown: 文書の中に版を宣言する欄はない。`.remarkrc.yaml` で対象の glob に対応付けた schema の版を使う。
- `v1` を削除する版も CHANGELOG の「移行の注意」に載せ、削除前に `doctor` が `v1` の参照の残りを報告できる状態にする。

### 3.5. `$schema` の参照の書き替え

- YAML データファイルは、modeline の参照を `v1` から `v2` へ書き替える。相対パスと公開 URL の両方を対象にし、公開 URL は `https://docs.specdojo.org/schemas/v2/<name>.schema.yaml` にする。
- Markdown は、`.remarkrc.yaml` の `@specdojo/docs-lint/remark/frontmatter-ajv2020` の `schemaRules`（frontmatter）と `@specdojo/docs-lint/remark/md-content` の `schemas`（本文構成）で、移行する文書の glob を `v2` の schema へ付け替える。`schemaRules` は最初に一致した規則だけを使うため、旧文書が残る間は、限定的な `v2` の glob を先に置く。
- VS Code 用の設定（`devcontainer` の scaffold が書く `yaml.schemas`）と、`$ref` で他の schema を指す schema も同じ版へ揃える。
- SpecDojo 本体では、`src/`・`packages/docs-lint/src/`・`templates/` にある schema のパスと公開 URL の直書き（読み込む schema と、生成する YAML の modeline）と、`package.json` の `validate:schema:*` も対象にする。`"schemas", "v1"` のようにパスを分けて組み立てる箇所も探す。
- 利用者側の書き替えは、機械的に直せるものは配布物の `dist/migrations/` に置く移行の道具で行い、できないものは移行のお知らせの `steps` に書く。実行可能な段はお知らせの `run` に、設定のキー操作は `edit_config` に、人が行う段は `manual` に書き、更新の道具 `@specdojo/update` が計画として扱えるようにする。

### 3.6. 移行のお知らせと更新の道具

お知らせの項目と条件の形は [notice.schema.yaml](../../../specdojo/schemas/v1/notice.schema.yaml)、表示と起票の動きは [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `移行のお知らせ（notice）` を正本とする。

- 版を上げるときは、`templates/notices/<id>.yaml` に移行のお知らせを必ず足す（must）。
- `applies_when` には、`v1` を参照しうるファイルがあることを、置き場や名前の条件（`dir_has_files`・`files_match` など）で書く。内容の条件を使わない場合は、`v1` の参照が実際に残っているかは `steps` で確かめさせる。
- `versions.min` は `v2` を同梱する版、`versions.below` は `v1` の同梱をやめる版にする。やめる版が決まるまでは `versions.below` を書かず、`v1` を同梱する間はお知らせを打ち切らない。
- `steps` は、対象と件数を確かめる手順（移行の道具は `--dry-run`）、書き替え、確認の順に書く。`verification` には移行後に通す検査（`validate:schema`・`exec validate`・lint）を書く。
- 新しい版を入れると古い版でしかできない手順が残るときは、`run` に `when: before_install` と `version: installed` を指定する。設定の書き換えは `edit_config`、新しい版で流す段は `when: after_install` と `version: target`、人が行う作業は `manual` として、実行順を明示する。
- `@specdojo/update` は計画を示して確認後に段を流す。`--dry-run` は表示だけ、`--yes` は確認を省くが人が行う段では止まる。文字列の段は手作業として扱い、`before_update: true` がある場合は導入前、それ以外は導入後に示す。
- 0.18.x 以前からの更新は `npx @specdojo/update` を使う。0.19.0 以降の `specdojo update` は道具へ委譲する。`notice list`・`notice apply`・`doctor` は表示・起票を担い、移行のコマンドは実行しない。

## 4. 禁止事項

- `v2` に上げる変更を避けるために、「1.0 を出すまでの例外」の条件を満たさない変更を `v1` へ入れない（互換を壊す変更が `v1` に紛れるため）。
- 1 ファイルだけを `v2` に置くなど、schema ごとに版の上げ時をずらさない（参照の整合が崩れるため）。
- 個々の schema ファイルに別の版番号を付けない（版の表し方が 2 通りになるため）。

## 5. 運用・見直しルール

- schema を変える変更では、「`v1` のまま行う変更」「`v2` に上げる変更」「1.0 を出すまでの例外」に照らして版の扱いを個票の対応結果へ書く。
- 見直しの条件: `v2` を実際に出すとき。`1.0.0` を出すときは、「1.0 を出すまでの例外」を消す。`v2` を出すときは、次の未対応の事項を確かめ直す。
- _UNDECIDED_: 次の事項は今の実装が対応しておらず、`v2` を出すまでに対応の方法を決める。
  - Markdown の文書ごとの版の宣言と、それによる schema の選択（今は glob だけで選ぶ）。
  - CLI 本体が直書きのパスで読む schema の、`v1` と `v2` の読み分け。
  - `doctor` による `v1` の参照の残りの検出。

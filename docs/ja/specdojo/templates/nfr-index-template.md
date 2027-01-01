---
specdojo:
  id: specdojo:nfr-index-template
  type: template
  status: ready
  rulebook: specdojo:nfr-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-index-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

## 1. 概要（対象範囲・管理方針）

_TODO_: 次の概要を基に、対象のシステム・業務と対象外、分冊に分ける目的を 1〜3 段落で記入する: _DELIVERABLE_OVERVIEW_

要求・合否基準・検証方法の正本は各 `nfr-<category>` 分冊とし、本書は要求本文や目標値を再掲しない。

- NFR の根拠とする文書: _NFR_BASIS_LINK_

## 2. カテゴリ一覧（8カテゴリ）

次の表は、カテゴリごとに本システムで守ることと、分冊で合否を判定する代表指標を示す。

<!-- 8 カテゴリは固定とし、行を増減しない。「代表指標」は測れる指標の名前だけを書き、目標値は書かない。 -->

| カテゴリ       | 本システムで守ること | 代表指標                    |
| -------------- | -------------------- | --------------------------- |
| 信頼性         | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 可用性         | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 保守性         | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 完全性         | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 機密性・安全性 | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 性能           | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 運用           | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |
| 操作性         | _QUALITY_TO_ENSURE_  | _REPRESENTATIVE_INDICATORS_ |

## 3. 分冊ドキュメント一覧（ID/参照先）

次の表は、カテゴリごとの分冊 ID と参照先を示す。参照先は本書と同じフォルダからの相対パスとする。1 分冊は 1 カテゴリだけを扱い、`part_of` で本書に属する。

<!-- 「備考」には、決まっていない目標値などを `_UNDECIDED_` を付けて、決める人と決める時機とともに書く。無い場合は「-」とする。分冊の担当は書かない。 -->

| カテゴリ       | 分冊 ID               | 参照先                   | 備考           |
| -------------- | --------------------- | ------------------------ | -------------- |
| 信頼性         | `nfr-reliability`     | `nfr-reliability.md`     | _VOLUME_NOTES_ |
| 可用性         | `nfr-availability`    | `nfr-availability.md`    | _VOLUME_NOTES_ |
| 保守性         | `nfr-maintainability` | `nfr-maintainability.md` | _VOLUME_NOTES_ |
| 完全性         | `nfr-integrity`       | `nfr-integrity.md`       | _VOLUME_NOTES_ |
| 機密性・安全性 | `nfr-security-safety` | `nfr-security-safety.md` | _VOLUME_NOTES_ |
| 性能           | `nfr-performance`     | `nfr-performance.md`     | _VOLUME_NOTES_ |
| 運用           | `nfr-operations`      | `nfr-operations.md`      | _VOLUME_NOTES_ |
| 操作性         | `nfr-usability`       | `nfr-usability.md`       | _VOLUME_NOTES_ |

## 4. 変更の入口（追加・統廃合・改定）

分冊を変えるときは本書を最初に更新する。次の表は、変更の種類ごとに更新する文書と、変更を終えたと判定する条件を示す。

<!-- 「例」には、このシステムで起こり得る変更を書く。ほかの列は、文書の構成が違う場合だけ直す。 -->

| 変更の種類 | 例               | 更新する文書                                                                                     | 完了条件                                                                  |
| ---------- | ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 追加       | _CHANGE_EXAMPLE_ | 本書のカテゴリ一覧・分冊一覧・導線、新分冊、検証する `sac-*`・`cbt-contracts` の該当行とテスト   | 新分冊が `part_of` で本書に属し、導線の表の検証の列が `（なし）` でない   |
| 削除       | _CHANGE_EXAMPLE_ | 本書のカテゴリ一覧・分冊一覧・導線、削除する分冊を指す `sac-*`・`cbt-contracts` の該当行とテスト | 削除した分冊 ID を指す文書がない                                          |
| 統合       | _CHANGE_EXAMPLE_ | 本書の分冊一覧・導線、統合先の分冊、旧分冊を指す `sac-*`・`cbt-contracts` の該当行とテスト       | 旧分冊の要求が統合先へ重複なく移り、検証導線が統合先を指す                |
| 分割       | _CHANGE_EXAMPLE_ | 本書の分冊一覧・導線、分割後の各分冊、`sac-*`・`cbt-contracts` の該当行とテスト                  | 旧分冊の要求が分割後のどれか 1 つだけに移り、検証導線が分割後の分冊を指す |
| 改定       | _CHANGE_EXAMPLE_ | 該当分冊、変更した要求を検証する `sac-*`・`cbt-contracts` の該当行とテスト                       | 分冊と受入条件・契約一覧の該当行・テストが同じ基準値を参照する            |

改定で分冊 ID と参照先が変わらない場合、本書のカテゴリ一覧・分冊一覧は更新しない。

## 5. 関連ドキュメント導線

次の表は、カテゴリごとに合否を確かめる検証、守るための運用、例外の判断記録をどの文書で辿るかを示す。検証先の契約一覧は「サービスの品質」の行とし、分冊の文書 ID と要件 ID で識別する。

<!-- 「検証」には、受入条件（`sac-` で始まる文書）と、`cbt-contracts` の行の要件 ID を書く。まだ無い文書は、リンクにせずコード表記にし「（未作成）」と書く。導線が無い欄は「（なし）」と理由を書く。 -->

| カテゴリ       | 検証（SAC/CBT）      | 運用（OPD/OPR）   | 判断記録          |
| -------------- | -------------------- | ----------------- | ----------------- |
| 信頼性         | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 可用性         | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 保守性         | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 完全性         | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 機密性・安全性 | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 性能           | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 運用           | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |
| 操作性         | _VERIFICATION_LINKS_ | _OPERATION_LINKS_ | _DECISION_RECORD_ |

- 測定する段と頻度、人が確かめるものと自動化しない理由: _CBT_POLICY_LINK_

---
specdojo:
  id: specdojo:trc-requirements-to-tests-sample
  type: project
  status: deprecated
  rulebook: specdojo:trc-requirements-to-tests-rulebook
  based_on:
    - specdojo:bac-sample
    - specdojo:prj-success-criteria-and-acceptance-criteria-sample
    - specdojo:atc-index-sample
    - specdojo:stc-index-sample
  supersedes: []
---

# 駄菓子屋きぬや 要求とテストの対応（初期リリース）

この sample は非推奨です。試験の型は、工程別の 13 種類から Contract-Based Testing の 5 種類の型へ組み直しました（0.18.0 から非推奨）。後継の完成例は [[specdojo:cbt-consistency-sample|契約の整合性の確認のサンプル]] を参照してください。

## 1. 目的と適用範囲

本書は、テストコードの tag（`@req:<要求文書ID>:<項目ID>`）と要求文書から生成した派生ビューであり、表を手で直さない。初期リリースで受入に必須の要求項目（現金販売の業務受入条件、成功基準と受入条件）と、それを検証する受入テスト・総合テストの対応を示す。

| 使う場面                             | 本書で確かめること                                          |
| ------------------------------------ | ----------------------------------------------------------- |
| 現金販売の受入・総合テストのレビュー | 対応テストのない要求項目、存在しない ID を指す tag          |
| 初期リリースの受入判断               | `充足` でない要求項目が残っていないか、受入を保留すべき項目 |
| ギャップの登録簿への転記             | 「ギャップと対応方針」の各行と直す生成元                    |

対象外は次のとおり。

- 成功基準 SC-02〜SC-06・SC-08・SC-10: 運用開始後に判定し、初期受入の合否に含めないため。
- [[specdojo:sac-sample|システム受入条件: 性能]]: 本書は業務と利用者の受入条件を対象とし、性能の条件とテストの対応は分冊 `trc-requirements-to-tests-performance` で扱うため。
- 単体・内部結合・外部結合のテスト: 項目単位でなく仕様の文書の単位で結ぶ段階であり、[[specdojo:trc-requirements-to-specs-sample|要求→仕様のビュー]] で扱うため（[[specdojo:tsp-index-sample|テスト戦略・方針]]）。

## 2. トレース対象の前提

- 要求の母集団（11 件）:
  - [[specdojo:bac-sample|現金販売の業務受入条件]] の BAC-01〜BAC-03（3 件）。
  - [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|成功基準と受入条件]] のうち初期リリースの受入に必須の SC-01・SC-07・SC-09・AC-01〜AC-05（8 件）。
- 確かめる段の割り当て: [[specdojo:atc-index-sample|受入テストカタログ 概要]] と [[specdojo:stc-index-sample|総合テストカタログ 概要]] の対象の表に従い、BAC-01〜BAC-03・AC-01・AC-02・AC-05 は受入・総合、SC-01・SC-07・SC-09・AC-03・AC-04 は受入だけとする。
- 走査したテストコード: `tests/acceptance/` と `tests/system/` の `@req:` tag（Playwright の tag）。自動化しないテストは、各 `atc-<term>` の「自動化しないテストのケース」の要求列から読む。
- 生成の手段と生成日: `specdojo test-docs generate` で 2026-12-01 に生成した。
- 生成元の版: `main` の `4f9e2c1`。
- 確認の手順: 同じ版で `specdojo test-docs generate --check` を実行し、差分がないことを確かめる。差分があれば生成元を確かめ、本書を直さずに再生成する。

## 3. トレースマトリクス

| 要求ID                                                      | 要求要約                                         | 確かめる段 | 対応テスト                                                                                                                                                    | 充足状況 | ギャップ               | 備考                      |
| ----------------------------------------------------------- | ------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------- | ------------------------- |
| `bac-sample BAC-01`                                         | 現金販売を確定して記録を照合する                 | 受入・総合 | 受入: `tests/acceptance/cash-sale/cash-sale.spec.ts`「現金販売を確定して照合できる」、総合: `tests/system/cash-sale/sale.spec.ts`「確定した販売が記録される」 | 一部充足 | 総合のテストが `fixme` | 受入: 有効、総合: `fixme` |
| `bac-sample BAC-02`                                         | 在庫不足なら販売を確定せず確認へ戻る             | 受入・総合 | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |
| `bac-sample BAC-03`                                         | 必須情報が不足した購入を未確定のまま引き継ぐ     | 受入・総合 | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |
| `prj-success-criteria-and-acceptance-criteria-sample SC-01` | 主要操作を迷わず完了できる                       | 受入       | 受入: `tests/acceptance/cash-sale/cash-sale.spec.ts`「初めての店番が迷わず会計を終える」                                                                      | 充足     | なし                   | 受入: 有効                |
| `prj-success-criteria-and-acceptance-criteria-sample SC-07` | 両代表が同じ判断をできる                         | 受入       | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |
| `prj-success-criteria-and-acceptance-criteria-sample SC-09` | つけ残高をその場で確認できる                     | 受入       | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |
| `prj-success-criteria-and-acceptance-criteria-sample AC-01` | 販売を記録できる                                 | 受入・総合 | 受入: `tests/acceptance/cash-sale/cash-sale.spec.ts`「販売を記録できる」、総合: `tests/system/cash-sale/sale.spec.ts`「確定した販売が記録される」             | 一部充足 | 総合のテストが `fixme` | 受入: 有効、総合: `fixme` |
| `prj-success-criteria-and-acceptance-criteria-sample AC-02` | 在庫・つけ残高と、日次売上・在庫低下を確認できる | 受入・総合 | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |
| `prj-success-criteria-and-acceptance-criteria-sample AC-03` | 主要操作で重大な行き詰まりがない                 | 受入       | 受入: `tests/acceptance/cash-sale/cash-sale.spec.ts`「初めての店番が迷わず会計を終える」                                                                      | 充足     | なし                   | 受入: 有効                |
| `prj-success-criteria-and-acceptance-criteria-sample AC-04` | 確認結果を追跡できる                             | 受入       | 受入: `tests/acceptance/cash-sale/cash-sale.spec.ts`「確認結果を後から照合できる」                                                                            | 充足     | なし                   | 受入: 有効                |
| `prj-success-criteria-and-acceptance-criteria-sample AC-05` | 在庫とつけを記録・更新できる                     | 受入・総合 | なし                                                                                                                                                          | 未着手   | 対応テストがない       | なし                      |

検査で見つけた母集団外・存在しない ID の参照は次のとおり。

| 参照ID                   | テスト                                                                 | 種別          | ギャップ                                                                      |
| ------------------------ | ---------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------- |
| `bac-sample BAC-09`      | 総合: `tests/system/cash-sale/sale.spec.ts`「確定前に取り消す」        | 存在しない ID | `bac-sample` に BAC-09 がない。消した項目または書き違いの tag                 |
| `sac-sample SAC-PERF-02` | 総合: `tests/system/cash-sale/sale.spec.ts`「混雑時も 2 秒で確定する」 | 母集団外      | 性能の条件は母集団外とし、分冊 `trc-requirements-to-tests-performance` で扱う |

## 4. 充足状況サマリ

| 充足状況           | 件数 |
| ------------------ | ---- |
| 充足               | 3    |
| 一部充足           | 2    |
| 未着手             | 6    |
| 合計               | 11   |
| 検査で見つけた参照 | 2    |

優先する要求項目と理由は次のとおり。

1. `bac-sample BAC-02`・`bac-sample BAC-03`: 在庫不足や情報不足の購入を誤って確定すると販売記録と在庫が食い違い、店主不在の店番で起きても気づけない。初期リリースの受入に必須で、受入・総合ともテストが 1 件もない。
2. `prj-success-criteria-and-acceptance-criteria-sample AC-02`・`prj-success-criteria-and-acceptance-criteria-sample SC-09`・`prj-success-criteria-and-acceptance-criteria-sample AC-05`: つけ残高の確認と記録は常連客との金銭の照合に直結し、受入に必須でテストがない。
3. `bac-sample BAC-01`・`prj-success-criteria-and-acceptance-criteria-sample AC-01`: 同じ総合のテストが `fixme` のままで、有効になるまで受入の根拠にしない。

## 5. ギャップと対応方針

| 対象                                                                                                                                                                                  | ギャップ                 | 直す生成元と直し方                                                                                                                                                                                                                                          | 解消の判定条件                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `bac-sample BAC-02`, `bac-sample BAC-03`                                                                                                                                              | 対応テストがない         | 在庫不足・情報不足の受入テストを `tests/acceptance/sale-hold/` に、総合テストを `tests/system/sale-hold/` に作成し、`@req:` tag を付ける                                                                                                                    | 再生成で両行が `充足` になる               |
| `prj-success-criteria-and-acceptance-criteria-sample SC-07`                                                                                                                           | 対応テストがない         | 両代表の答えの一致を確かめる自動化しないケースを `atc-stock-credit-check` の表に書き、要求列に SC-07 を入れる                                                                                                                                               | 再生成で該当行が `充足` になる             |
| `prj-success-criteria-and-acceptance-criteria-sample SC-09`, `prj-success-criteria-and-acceptance-criteria-sample AC-02`, `prj-success-criteria-and-acceptance-criteria-sample AC-05` | 対応テストがない         | つけ残高・在庫と、日次売上・在庫低下の一覧の受入テストを `tests/acceptance/stock-credit-check/` に、AC-02・AC-05 の総合テストを `tests/system/stock-update/` に、日次売上一覧の総合テストを `tests/system/cash-sale/` に作成し、該当の `@req:` tag を付ける | 再生成で 3 行が `充足` になる              |
| `bac-sample BAC-01`, `prj-success-criteria-and-acceptance-criteria-sample AC-01`                                                                                                      | 総合のテストが `fixme`   | `tests/system/cash-sale/sale.spec.ts` の `fixme` の原因を解消して有効にする                                                                                                                                                                                 | 再生成で 2 行が `充足` になる              |
| `bac-sample BAC-09`                                                                                                                                                                   | 存在しない ID を指す tag | 取消の受入条件を `bac-sample` に追加して項目 ID を定め、tag を差し替える。追加しないなら tag とテストを消す                                                                                                                                                 | 再生成で存在しない ID の参照から行が消える |

各行はプロジェクト登録簿（PJR）の登録候補として追跡し、担当と期限は本書に持たない。

## 6. 変更履歴と更新ルール

次のいずれかが起きたら、本書を直さずに `specdojo test-docs generate` で再生成し、生成日と生成元の版を改める。

- 母集団の要求文書で項目が追加・削除された。
- 受入・総合テストのコードで `@req:` tag が追加・変更・削除された、またはテストが有効・無効（`skip`・`fixme`）に変わった。
- カタログ概要の段の割り当てが変わった。

| 生成日     | 生成元の版 | 前回から充足状況が変わった要求項目                                             | 契機                             |
| ---------- | ---------- | ------------------------------------------------------------------------------ | -------------------------------- |
| 2026-12-01 | `4f9e2c1`  | `prj-success-criteria-and-acceptance-criteria-sample AC-04`: `未着手` → `充足` | 受入テストに確認結果の照合を追加 |
| 2026-04-27 | `b83d0a7`  | なし（初回生成）                                                               | 現金販売の受入・総合テストの作成 |

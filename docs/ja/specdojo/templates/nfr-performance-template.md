---
specdojo:
  id: specdojo:nfr-performance-template
  type: template
  status: ready
  rulebook: specdojo:nfr-performance-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-performance-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、対象処理と、性能を定める目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

処理が遅れると、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

## 2. 適用範囲・負荷条件

負荷条件と根拠を、次の表で定める。

<!-- 負荷の異なる時間帯ごとに行を足す。「処理件数」は、単位の時間（1 秒・1 時間など）も書く。「根拠」には、実績か計画の文書を書く。 -->

| 区分     | 時間帯       | 同時操作数              | 処理件数                    | データ量      | 根拠         |
| -------- | ------------ | ----------------------- | --------------------------- | ------------- | ------------ |
| ピーク時 | _LOAD_HOURS_ | _CONCURRENT_OPERATIONS_ | _PROCESSING_COUNT_PER_TIME_ | _DATA_VOLUME_ | _LOAD_BASIS_ |
| 平常時   | _LOAD_HOURS_ | _CONCURRENT_OPERATIONS_ | _PROCESSING_COUNT_PER_TIME_ | _DATA_VOLUME_ | _LOAD_BASIS_ |

- 応答時間の起点と終点: _RESPONSE_TIME_START_AND_END_
- 外部依存の遅延の扱い: _EXTERNAL_DELAY_HANDLING_

<!-- 「外部依存の遅延の扱い」には、外部サービスごとに、計測に含めるか除くかを書く。 -->

## 3. 性能要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。応答時間は平均でなく P95・P99 などの分位で書く。基準は数値・単位・比較方向（以上・以内）で書く。「備考」には、適用する負荷条件（ピーク時・平常時）を書く。基準が未決の要件は、決まるまでの判定のしかたを併記する。廃止した要件 ID は再利用しない。 -->

| 要件ID         | 内容                  | 指標            | 基準                  | 備考                       |
| -------------- | --------------------- | --------------- | --------------------- | -------------------------- |
| `nfr-perf-001` | _REQUIREMENT_CONTENT_ | 応答時間（P95） | _CRITERION_WITH_UNIT_ | _LOAD_CONDITION_AND_NOTES_ |
| `nfr-perf-002` | _REQUIREMENT_CONTENT_ | 処理件数        | _CRITERION_WITH_UNIT_ | _LOAD_CONDITION_AND_NOTES_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・計測条件・判定時期と、満たせば合格とする条件を示す。基準値は「性能要件一覧」に従う。

<!-- 要件 ID ごとに行を足す。「測定環境・計測条件」には、本番相当か、外部依存をスタブにするか、計測時間、試行回数を書く。「合格条件」には、複数回測ったときに全回・最も悪い回・分位のどれで決めるかを書き、基準値は書き写さず「基準以内」と書く。 -->

| 要件ID         | 測定方法             | 測定環境・計測条件                       | 判定時期            | 合格条件         |
| -------------- | -------------------- | ---------------------------------------- | ------------------- | ---------------- |
| `nfr-perf-001` | _MEASUREMENT_METHOD_ | _MEASUREMENT_ENVIRONMENT_AND_CONDITIONS_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ |
| `nfr-perf-002` | _MEASUREMENT_METHOD_ | _MEASUREMENT_ENVIRONMENT_AND_CONDITIONS_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 関連ドキュメント導線

基準値や負荷条件を変えたときは、次の表の受入条件・契約とテスト・運用監視を見直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。受入条件は設ける場合、判断記録は判断がある場合だけ残す。 -->

| 種別           | ドキュメントID       | 目的                                                        |
| -------------- | -------------------- | ----------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_ | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト  |
| NFR 全体の入口 | _NFR_INDEX_LINK_     | 他の非機能要件との位置づけ                                  |
| 受入条件       | _SAC_LINK_           | _TARGET_REQUIREMENT_IDS_ の合否判定                         |
| 運用監視       | _OPD_LINK_           | _TARGET_REQUIREMENT_IDS_ の運用時の監視閾値                 |
| 判断記録       | _DECISION_RECORD_    | _TARGET_REQUIREMENT_IDS_ の基準値・負荷条件・測定手段の判断 |

## 6. 未決事項

<!-- 決まっていない負荷条件・基準値・測定手段ごとに行を足す。無い場合は、この章を削除する。決める人と決める時機は「当面の扱い」の文に含め、列を増やさない。 -->

| 論点                            | 当面の扱い         | 決まったときに直す要件ID |
| ------------------------------- | ------------------ | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_ | _TARGET_REQUIREMENT_IDS_ |

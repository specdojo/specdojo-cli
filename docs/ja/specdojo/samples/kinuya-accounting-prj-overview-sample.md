---
specdojo:
  id: specdojo:kinuya-accounting-prj-overview-sample
  type: project
  status: draft
  rulebook: specdojo:prj-overview-rulebook
---

# プロジェクト概要: きぬや会計

きぬや会計は、日次の締めの結果から年度の決算書までをつなぎ、店主が会計数値の根拠を説明できる状態を支援する。

## 1. 背景

販売管理から日次の締めの結果を受け取る。現行の会計方法、作業負荷、誤りの実績は入力にない。

| 問題候補                               | 頻度・影響                                         |
| -------------------------------------- | -------------------------------------------------- |
| 元記録と仕訳の対応が失われる可能性     | 未測定。会計担当への聞き取りと元記録照合で確認する |
| 月次と年度で異なる数値を参照する可能性 | 未測定。現行帳票と締め記録を比較する               |

## 2. 必要性

日次から年度までを同じ根拠で説明する仕組みが必要である。現行方法では実現できないという根拠と導入を急ぐ期限は未提供であり、着手判断前に店主への確認を要する。

_ASSUMPTION_: 日次と締めの対応を残すことで、店主の差異調査の負荷を減らせるという価値仮説を置く。初回月次試行で説明可能性、初年度試行で年度までの追跡を確かめる。

## 3. 基本的な考え方

1. 元記録を残す: 会計処理の結果から販売管理の締めの結果へ戻れるようにする。
2. 境界を保つ: 販売管理の取引を会計側から変更しない。
3. 人が判断する: 会計方針と受入可否は人間が決める。

## 4. 実現したいこと

店主と会計担当が、日次・月次・年度の数値と税理士への月次出力を元記録に結び付けて説明できること。詳細な境界は [[specdojo:kinuya-accounting-prj-scope-sample|スコープ]] に定める。

## 5. 期待効果

初期の仮説であり、達成実績ではない。

### 5.1. 初期公開指標

| 観点       | 指標                                      | 目標                                                 | 測定方法                             |
| ---------- | ----------------------------------------- | ---------------------------------------------------- | ------------------------------------ |
| 説明可能性 | 元記録へ戻れた試行ケース数 / 対象ケース数 | 値は未確定。初回試行前に店主が対象ケースと値を決める | 会計担当が根拠を指し示せたか観察する |

### 5.2. 短期指標

| 観点     | 指標                     | 初期目標                                 | 測定方法                                             |
| -------- | ------------------------ | ---------------------------------------- | ---------------------------------------------------- |
| 月次負荷 | 初回運用月の差異調査時間 | 現行月の時間を測定後、店主が改善幅を決定 | 作業時間と差異の原因を記録し、取引量の違いを分離する |

### 5.3. 中長期指標

| 観点     | 指標                               | 初期目標                           | 測定方法                                                       |
| -------- | ---------------------------------- | ---------------------------------- | -------------------------------------------------------------- |
| 年度説明 | 年度決算で根拠不明のまま残る項目数 | 初年度の判定値は試行前に店主が決定 | 年度末に根拠照合を行い、担当交代・取引量など外部要因を併記する |

## 6. 前提条件

- 販売管理から日次の締めの結果を受け取る境界を維持する。
- _ASSUMPTION_: 仕訳・試算表・決算書を用いる会計方式を想定する。適用する税・会計制度、税率、法定様式は未確認である。
- 科目対応、年度区切り、期首残高、決算整理の方針は未提供。確定しなければ数値の受入を決められない。
- 公開例に実取引や個人情報を含めない。業務で AI を使うとの入力はない。
- _UNDECIDED_: 実担当と承認権限は、初回試行前に店主が割当を確認する。本文の店主・会計担当は候補の役割名である。

## 7. 通しの文書の目次

本書を入口に、次の順で読む。月次出力は変更 CH-01 による追加である。未決事項のある draft であり、実際の会計・税務判断の手本としては承認されていない。

- prj: [[specdojo:kinuya-accounting-prj-scope-sample|prj-scope]]、[[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample|prj-success-criteria-and-acceptance-criteria]]。
- CDFD: [[specdojo:kinuya-accounting-cdfd-overview-sample|cdfd-overview]]、[[specdojo:kinuya-accounting-cdfd-sample|cdfd]]。
- BR: [[specdojo:kinuya-accounting-br-daily-sample|br-daily]]、[[specdojo:kinuya-accounting-br-monthly-sample|br-monthly]]、[[specdojo:kinuya-accounting-br-annual-sample|br-annual]]、[[specdojo:kinuya-accounting-br-export-sample|br-export]]。
- BPS: [[specdojo:kinuya-accounting-bps-daily-sample|bps-daily]]、[[specdojo:kinuya-accounting-bps-monthly-sample|bps-monthly]]、[[specdojo:kinuya-accounting-bps-annual-sample|bps-annual]]、[[specdojo:kinuya-accounting-bps-export-sample|bps-export]]。
- BES: [[specdojo:kinuya-accounting-bes-daily-sample|bes-daily]]、[[specdojo:kinuya-accounting-bes-monthly-sample|bes-monthly]]、[[specdojo:kinuya-accounting-bes-annual-sample|bes-annual]]、[[specdojo:kinuya-accounting-bes-export-sample|bes-export]]。
- BAC: [[specdojo:kinuya-accounting-bac-sample|bac]]。

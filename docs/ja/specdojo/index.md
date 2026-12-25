# SpecDojo 型（Kata）

SpecDojo が提供する型（Kata）の入口です。ここには成果物そのものではなく、成果物を作成・検証・更新するための文書を置きます。

## 1. 最初に読む文書

全体像から読む場合は [全体概要ガイド](./guides/specdojo-overview-guide.md) から始めてください。まず一度手を動かす場合は [Quick Startガイド](./guides/quick-start-guide.md)、やりたいことから進め方を探す場合は [ユースケース別ガイド](./guides/use-case-guide.md)、目的から guide と reference を探す場合は、全体概要ガイドの `目的別の次の読み物` を参照します。

| 目的                                     | 参照先                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| SpecDojo 全体の構成と流れを知る          | [全体概要ガイド](./guides/specdojo-overview-guide.md)        |
| 使う環境に必要な道具を入れる             | [環境の準備ガイド](./guides/environment-setup-guide.md)      |
| まず一度、最短で手を動かす               | [Quick Startガイド](./guides/quick-start-guide.md)           |
| やりたいことから進め方を探す             | [ユースケース別ガイド](./guides/use-case-guide.md)           |
| つながりのある文書をまとめて作る         | [文書の一式を作るガイド](./guides/document-set-guide.md)     |
| 成果物の種類、目的、書き方の正本を調べる | [成果物リファレンス](./references/deliverables-reference.md) |
| CLI のコマンドとオプションを調べる       | [CLIコマンドリファレンス](./references/command-reference.md) |
| 文書の分類と配置を確認する               | [ドキュメント構成ガイド](./guides/docs-structure-guide.md)   |
| トラックの構成と実行順序を設計する       | [トラック設計ガイド](./guides/track-design-guide.md)         |

## 2. 資料の配置

| ディレクトリ      | 置いてある資料                   |
| ----------------- | -------------------------------- |
| `philosophy/`     | 規約の前提となる方針・概念       |
| `guides/`         | 全体像、判断方法、操作手順       |
| `references/`     | 成果物、コマンドなどの一覧・比較 |
| `standards/`      | 文書種別を横断する共通規約       |
| `rulebooks/`      | 成果物ごとの記述規則             |
| `recipes/`        | 成果物を作成・更新する手順と判断 |
| `templates/`      | 成果物の雛形                     |
| `samples/`        | 成果物の記述例                   |
| `exec-templates/` | plan / result 生成用の内部雛形   |

種別ごとに答える問いの違い、責務分担、exec plan からの参照方法は [[specdojo:kata-guide|型の活用ガイド]] を参照します。

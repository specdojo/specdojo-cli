---
specdojo:
  id: _PROJECT_ID_:pm-orchestrator-playbook
  type: project
  status: draft
  rulebook: specdojo:pm-orchestrator-playbook-rulebook
  supersedes: []
---

# _PROJECT_NAME_ の統括オーケストレーター運用メモ

## 1. 目的と適用範囲

統括の project `_PROJECT_ID_` で統括オーケストレーターを動かすときの、この project に固有の決まりを残します。管理する project は、設定の `projects._PROJECT_ID_.coordinator.manages` を正とします。

- 手順は skill `coordinator-orchestrator` に、設計と検査は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] に従います。ここには再掲しません。
- 本書は `config scaffold --coordinator` が置いた初めの内容です。運用で分かった事実に合わせて書き直します。

## 2. agent の使い分けと癖

- 統括は、`package.json` の `orch:coordinator:` で始まる script で起動します。権限の設定を外さないよう、`orchestrator launch` を手で組み立てて起動しません。
- 計画の案は、利用者が決めた時刻に 1 日 1 回作ります。
- agent の癖は、起きた事例の日付を添えて次の表に足します。

| agent                      | 癖・制約                                                         | 対応                                            |
| -------------------------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| `coordinator-orchestrator` | 承認・close・push・実行はできない。書き込みは `base_path` に限る | 利用者か、各 project のオーケストレーターへ回す |

## 3. 実行の運び方

初めは、次の順に対話で流します。routine は、1 日分を通して確かめ、利用者が決めてから有効にします。

```bash
npx specdojo coordinator collect --project _PROJECT_ID_
npx specdojo coordinator dashboard --project _PROJECT_ID_
```

- 計画の承認は、利用者が `npx specdojo coordinator plan approve` を自分の名前（`--by`）で実行します。
- 1 日の上限は `coordinator.limits` を正とします。変えたときは、根拠をここに書きます。

## 4. 止まったときの再開

| 止まり方                 | 原因の例                                                      | 再開の仕方                                                                       |
| ------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `collect` が終了コード 2 | 管理する project の統合ブランチや同期の専用ブランチが読めない | `unreadable` の理由を直し、`collect` を流し直す。直るまでその project は選ばない |
| `grant` が `refused`     | 計画の期限切れ、承認の後の表の書き換え、相手の CLI の版が古い | 理由を読み、計画の案を作り直して承認を得るか、相手の CLI を更新する              |

## 5. close の前の確かめ方

翌朝の `collect` で、前日の計画の項目が close まで進んだかを見ます。進んでいない項目は、実行した project のオーケストレーターへ確かめを回します。統括は、管理する project の項目も計画の decision も close しません。

## 6. 保護された設定の扱い

統括の skill・権限設定・起動 script と、`coordinator`・`coordinated_by` の宣言は、統括が書き換えません。変更が要るときは、この project に question か todo を起票して案を書き、利用者が反映します。

- 管理する project を足すときは、`npx specdojo config scaffold --coordinator --project _PROJECT_ID_ --manages <id> --provider <claude|codex>` を使います。両方の宣言がそろいます。
- 配布物の更新は、`npx specdojo update --files-only` で差分を確かめて選びます。

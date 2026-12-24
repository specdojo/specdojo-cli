---
name: specdojo-joining
description: すでに運用中の SpecDojo プロジェクト（orchestrator brief が段階 3）に後から参加した人へ、プロジェクトの概要（project_context・開いている epic・最近 2 週間の decision）、最初に読む文書、Contribute の候補、名簿（pm-members.yaml）と手元の設定（user.nickname）への登録から最初の 1 件の着手までを案内する手順。手元の設定に user.nickname が無い、聞いた答えが名簿に無い、または名簿にある人が案内を求めたときに使う。 Use when someone joins a SpecDojo project that is already operating (stage 3), when user.nickname is not set or is not in the roster, or when a member asks for guidance. Gives a project overview, documents to read, contribution candidates, roster registration, and the first piece of work.
---

# SpecDojo のプロジェクトに後から参加した人を案内する

この skill は、すでに動いているプロジェクトに後から入った人（または案内を求めたメンバー）へ、オーケストレーターが全体像から最初の 1 件の着手までを事実だけで案内する手順である。状態やファイルを変える操作は、オーケストレーター本文の「承認の聞き方」に従う。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 使う条件

`npx specdojo orchestrator brief --project <project-id>` が段階 3（`3 operating`、運用中）で、次のどれかに当たるときに使う。

- 手元の設定（`.specdojo/specdojo.local.config.json`）に `user.nickname` が無いとき（`brief` の `missing-nickname` 注意）。まだ誰が使っているか聞いていなければ、先に人の名簿（設定の `members_path`、既定 `<base_path>/030-project-management/pm-members.yaml`）を読み、「名簿のどなたですか、それとも新しく参加された方ですか？」と 1 問だけ聞く。名簿にある `nickname`（または別名）と答えた場合は、承認を得て `npx specdojo config set-user --nickname <name>` で手元の設定に覚え、案内を求められていなければここで終える。
- オーケストレーターが聞いた答えが人の名簿に無いとき、または新しく参加したと答えたとき。
- すでに名簿にある人が、プロジェクトの概要・読む文書・Contribute の候補の案内を求めたとき（手順 4 の名簿への追加は飛ばし、`user.nickname` が未設定なら設定したうえで候補の選択と着手だけを案内する）。

## 手順

手順 1〜3 は読み取りだけで進め、集めた事実をまとめて示す。各段の事実は登録簿・実在する文書・`orchestrator brief` と `config show` の出力からだけ取り、推測で埋めない。

### 1. 概要を示す（10 行ほど）

次の 3 点を読み、合わせて 10 行ほどにまとめる。該当が無い項目は推測で補わず「なし」と伝える。

- **プロジェクトの概要**: `.specdojo/specdojo.config.json` の対象 project の `project_context`（既定 `["prj-overview"]`）が指す文書を読む。パスは `.specdojo/doc-index.json` があれば `npx specdojo index lookup <project-id>:<id>` で引き、無ければ `<base_path>/` 配下の該当ファイルを探す。未作成ならリポジトリ直下の `README.md`（または `README.ja.md`）があれば読み、それも無ければ概要文書が未作成と伝える。
- **開いている `epic` と子の進み具合**: `<project_register_path>/generated/pjr-epic-items.md` があれば参照し、無ければ個票 `pjr-*.md` の `item_type: epic` と各個票の `derived_from` を読む。終端状態（`done`・`decided`・`rejected`・`deferred`）でない `epic` の ID・タイトルと、直接の子項目の完了数・総数・進行中の内訳をまとめる。
- **最近 2 週間の `decision`**: `<base_path>/controls/generated/pm-decision-log.md` または `item_type: decision` の個票から、現在日から遡って 14 日以内の `decision`（`completed_at` が 14 日以内の `decided`、または `registered_at` が 14 日以内の未決項目）の ID・タイトル・`conclusion`（未決なら検討中である旨）を挙げる。

### 2. 読む文書を挙げる（目的別に 3 つまで）

次の 3 つの目的ごとに、実在を確かめた文書だけを最大 3 つ挙げる。存在しない枠は挙げない。

1. **全体を知る**: 手順 1 で確かめた `project_context` の文書（無ければ `README.md` / `README.ja.md`）。
2. **登録簿の使い方**: `node_modules/specdojo/docs/ja/specdojo/guides/register-operation-guide.md`（リポジトリ内に `docs/ja/specdojo/guides/register-operation-guide.md` があればそちら）。
3. **そのプロジェクトの運用メモ**: `npx specdojo where playbook --project <project-id>` が示すパス（出力に `(does not exist)` が付かず実在するときだけ）。

### 3. Contribute の候補を勧める（5 件まで）

登録簿の個票 `pjr-*.md`（`generated/pjr-views-by-status.md`・`generated/pjr-views-by-owner.md` があれば併用）と `orchestrator brief` の出力から、次の 3 種類に当たる項目を集め、合わせて 5 件までを理由つきで勧める。

- **担当が未定で難しさが `easy`・`medium` の `todo`**: `item_type: todo`、`item_status: open`、個票 frontmatter に `owner` が無い（一覧の担当が `_TODO_` または `-`）、かつ `difficulty` が `easy` または `medium` の項目。`depends_on` に未完了（`done` / `decided` 以外）の先行項目があるものは外す。
- **答えを待つ `question`**: `item_type: question` で終端状態でない項目。
- **人の確かめを待つ `review` の項目**: `item_status: review` の項目（`brief` の `review` 注意にも出る）。

各候補には ID・種類（または `review`）・タイトル（`todo` は `difficulty` も）と、個票の `概要`・`完了条件`・優先度・`epic` との関係に基づく勧める理由を添える。5 件未満なら在る分だけを出し、0 件なら該当が無いことを伝えて新規起票や相談を案内する。

### 4. 最初の一歩を進める

状態やファイルを変える各操作は「承認の聞き方」に従って承認を得てから実行し、質問は 1 問ずつ行う。

1. **名簿への登録**（まだ人の名簿 `members_path` に無い人のみ）:
   - 使いたい `nickname`（英小文字か数字で始まる `[a-z0-9_-]`、1〜63 文字。人の名簿と `.specdojo/agent-members.yaml` に重ならないもの）、公開可能な `display_name`、担う `roles`（`roles_path` の `pm-roles.yaml` にある Role code、無ければ標準ロール `DEV`・`BA` などから 1 件以上。人間 member に `[]` は使わない）を順に聞く。
   - 名簿の `email` は使わず `email: null` とする（公開文書では `null` を推奨）。手元の設定の `user.nickname` のほかに個人の情報を書かない。
   - プロジェクトの運用に合わせ、承認を得て `feature/<project-id>/add-member-<nickname>` で `pm-members.yaml` に `type: human`・`email: null` で記帳して commit する（手元統合なら統合ブランチへ `--no-ff` で取り込む）か、PR・管理者承認を通す運用なら追加の `todo` を `npx specdojo register add --project <project-id> --type todo ... --by specdojo-orchestrator --commit` で起票する。
2. **手元の設定に覚える**:
   - 主の作業ツリーの `pm-members.yaml` に `nickname` が入った状態で、承認を得て次を実行し、`.specdojo/specdojo.local.config.json`（Git 管理外）に `user.nickname` を記録する。

     ```bash
     npx specdojo config set-user --nickname <nickname>
     ```

   - `config set-user` と設定の読み込みは人の名簿に無い `user.nickname` を拒むため、名簿追加が起票や PR 待ちの間は実行せず、取り込み後に実行することを案内する。
3. **勧めた中から 1 件を選んで着手する**:
   - 手順 3 の候補から 1 件を選んでもらい、種類に応じて進める。
     - `todo`: 必要なら担当ロール（`--owner <ROLE>`）や完了条件（skill `specdojo-criteria-writing`）を承認を得て整え、既定では `npx specdojo exec run --project <project-id> --register <PJR-XXXX> --worktree` で流す（本人やオーケストレーターでの実装を指定されたときは本文と skill `specdojo-exec-in-session` に従う）。
     - `question`: 個票の論点を確認して答えを決め、`決定内容` と `承認` を埋めたうえで `npx specdojo register close --project <project-id> --id <PJR-XXXX> --status decided --conclusion "<結論>" --by <actor> --commit` で記録する。
     - `review`: skill `specdojo-close-check`（`.agents/skills/specdojo-close-check/SKILL.md`）に従い、差分・個票の `対応結果`・`result` を完了条件と 1 項目ずつ照らして確かめる。

## してはいけないこと

- 登録簿・文書・`brief` などの出力に無い事実を推測で補う、または実在しない文書を読む文書に挙げる。
- 名簿の `email` を使う（公開文書では `null` にする）、手元の設定の `user.nickname` のほかに個人の情報を書く、Git の設定から人を推測する。
- 人の名簿にまだ入っていない `nickname` を `.specdojo/specdojo.local.config.json` に直接書く。
- 承認なしに名簿・手元の設定・登録簿の状態を変える、または一度に複数の質問をまとめる。
- 認証情報・秘密鍵・`.env`・`secrets/` を読む。

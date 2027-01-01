// register の日本語の文の表。鍵と差し込む値の正本。
export const ja = {
  "common.none": "該当なし",
  "common.listSeparator": "、",

  "column.type": "分類",
  "column.status": "ステータス",
  "column.title": "タイトル",
  "column.priority": "優先度",
  "column.owner": "担当",
  "column.registered": "登録日",
  "column.sourceItem": "元の項目",
  "column.derivedItem": "派生先",
  "column.predecessor": "先行項目",
  "column.successor": "後続項目",
  "column.origin": "起票元",
  "column.childItem": "子項目",

  "epic.summary": "track: {track} / ステータス: {status}",
  "epic.noChildren": "子項目なし",

  "triage.entry": "仕分け（{date}、{by}）: {body}",
  "triage.sentenceSeparator": "。",
  "triage.priority": "優先度の案は {proposal}（今は {current}）",
  "triage.reason": "理由: {note}",
  "triage.created": "起票: {items}",
  "triage.createdItem": "{id}（{type}）",
  "triage.only": "仕分けのみ",

  "origin.repository": "起票元のリポジトリの名前として {name} を記録します。",
  "origin.repositoryFromDirectory":
    "起票元のリポジトリの名前として {name}（フォルダの名前）を記録します。別の名前にするには .specdojo/specdojo.config.json の repository_name に書きます。",

  "execSettings.missing":
    "agent で実行するための設定がありません: {files}。agent に任せる前に `{command}` で用意してください。",

  "owner.mismatch":
    "{id} の担当のロールは {owner} ですが、--by の {actor} が持つロールは {roles} です。記帳は止めません。意図した記帳なら {flag} を付けると、警告を出さず、event の理由に残します。",
  "owner.noRoles": "なし",

  "work.section": "作業内容",
  "work.noReason": '{row} is "{state}" without a reason in メモ',
  "work.mismatch":
    "the 作業内容 table of {id} does not match the work done: {issues}. Set each row to done, or write why it remains in メモ.",

  "push.scopeHeading": "{branch} の範囲の外のファイルを含む commit があります（<commit>: <path>）:",
  "push.scopeFix": "直し方: {branch} には {scope} の配下だけを含められます。",
  "push.scopeSeparator": " と ",
  "push.scopeFixDetail":
    "該当ファイルを commit から外し（git rebase -i で分ける）、feature ブランチと PR で develop へ入れてください。",
  "push.shapeHeading": "個票とイベントの形の違反があります（{path}/ 配下の <file>: <内容>）:",
  "push.shapeFix":
    "直し方: 個票を手で編集せず `specdojo register update|start|...` で遷移し、event を追記し直してください。",
  "push.shapeFixDetail":
    "event の欠落・不一致は、該当 PJR-ID の events/pjr-XXXX.yaml と個票の item_status をそろえます。",

  "commit.start": "着手: {title}",
  "commit.review": "確認待ち: {title}",
  "commit.wait": "待ち: {title}",
  "commit.close": "完了: {title}",
  "commit.decide": "決定: {title}",
  "commit.reject": "却下: {title}",
  "commit.defer": "見送り: {title}",
  "commit.reopen": "再開: {title}",
  "commit.runReview": "実行して確認待ち: {title}",
  "commit.runWait": "実行が停止: {title}",

  "commit.update": "{changes}を更新: {title}",
  "commit.nameSeparator": "・",
  "commit.moreNames": "{names}ほか{count}件",
  "commit.field.id": "トピック",
  "commit.field.status": "ステータス",
  "commit.field.title": "タイトル",
  "commit.field.description": "概要",
  "commit.field.input": "入力",
  "commit.field.type": "分類",
  "commit.field.track": "track",
  "commit.field.domains": "領域",
  "commit.field.priority": "優先度",
  "commit.field.difficulty": "難易度",
  "commit.field.owner": "担当",
  "commit.field.registered": "登録日",
  "commit.field.start_on": "開始予定日",
  "commit.field.due": "期限",
  "commit.field.completed": "完了日",
  "commit.field.conclusion": "結論",
  "commit.field.block_reason": "待ちの理由",
  "commit.field.approach": "進め方",
  "commit.field.targets": "対象",
  "commit.field.sources": "手本",
  "commit.field.target_path": "成果物パス",
  "commit.field.target_rulebook": "rulebook",
  "commit.field.derived_from": "元の項目",
  "commit.field.depends_on": "依存",
  "commit.field.autopilot": "夜間の承認",
  "commit.field.commit_type": "commit の種別",
  "commit.field.commit_scope": "commit の scope",
  "commit.field.read_only": "調査のみ",

  "option.section":
    "Name of the ticket section to replace (without heading numbers, e.g., '完了条件'; repeatable, paired in order)",
  "option.workRow": "Update the row with this No in the 作業内容 table",
  "option.workAdd": "Add a row with this title to the 作業内容 table",
  "option.workTitle": "New 作業 cell for --work-row",
  "option.workOwner": "New 担当 cell for --work-row, or owner of --work-add",
  "option.workStatus": "New 状態 cell for --work-row, or state of --work-add (default open)",
  "option.workMemo": "New メモ cell for --work-row, or memo of --work-add (default -)",
} as const;

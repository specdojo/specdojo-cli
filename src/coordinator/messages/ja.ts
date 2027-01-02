export const ja = {
  "common.none": "なし",

  "dashboard.heading": "統括 {coordinator}（{collectedAt}、期限の基準日 {today}）",
  "dashboard.refs": "{count}（{refs}）",
  "dashboard.column.overdue": "期限超過",
  "dashboard.column.blocked": "依存で停止",
  "dashboard.column.inbox": "受信箱",

  "plan.title": "{date} の実行計画",
  "plan.description": "{date} に autopilot を付ける項目の計画（{count} 件）",
  "plan.section": "決定内容",
  "plan.column.order": "順",
  "plan.column.reason": "理由",
  "plan.column.difficulty": "難しさ",
  "plan.collectedAt": "`coordinator collect` の実行時刻: {time}",
  "plan.readCommits": "{project}（{repository}）の読んだ commit: {commits}",
  "plan.unreadable": "{project}（{repository}）は読めなかった: {reason}",

  // `config scaffold --coordinator` の画面。
  "scaffold.configMissing": "設定がありません: {path}。先に npx specdojo init を実行してください",
  "scaffold.providerRequired":
    "統括を起動する provider を --provider で渡してください（{supported}）。何も書いていません",
  "scaffold.providerUnsupported":
    "provider {provider} は統括の起動に対応していません。統括の権限を絞る設定の雛形が無いためです。何も書いていません。使える provider: {supported}",
  "scaffold.projectRequired":
    "統括の project を --project で渡してください。何も書いていません。選び間違えると別の project が統括になるため、今のブランチや current_project からは選びません",
  "scaffold.unknownProject":
    "project {project} は設定にありません。何も書いていません。先に npx specdojo project add --project {project} --name <name> を実行してください",
  "scaffold.otherCoordinator":
    "この設定では {other} がすでに統括です。何も書いていません。skill と権限設定の置き場はリポジトリに 1 つのため、{project} を統括にするには、先に {other} の coordinator と、それを指す coordinated_by を外してください",
  "scaffold.basePath":
    "project {project} の ID か base_path（{path}）は、権限設定と起動 script に書けません。何も書いていません。base_path は、リポジトリの中のフォルダを相対パスで指し、文字・数字・空白・「.」「_」「-」「/」だけにしてください",
  "scaffold.managesRequired":
    "管理する project を --manages <id> で 1 つ以上渡してください。何も書いていません",
  "scaffold.invalid": "統括の宣言に誤りがあります。何も書いていません:",
  "scaffold.managedByOther":
    "project {project} は、すでに別の統括 {other} を coordinated_by で指しています",
  "scaffold.externalUnreadable":
    "external_projects の {alias} の先（{path}）の設定を読めないため、この統括を指しているかを確かめられません",
  "scaffold.externalUndeclared":
    "external_projects の {alias} の先（{path}）が、この統括を指していません。別のリポジトリの設定は書き換えません。先に相手の .specdojo/specdojo.config.json へ次を足してください:\n{snippet}",
  "scaffold.configUnchanged": "変更していません（宣言はすでにそろっています）: {path}",
  "scaffold.docsSiteMissing":
    "{script} は足していません。文書サイトの {name} が入っていないためです。使うときは npm install --save-dev {name} を実行し、このコマンドをもう一度実行してください",
  "scaffold.nextDocs":
    "統括の作業ツリーで npm run {script} を実行し、管理する project とプロダクトの文書を 1 つのサイトで見る（この script が前からあるときは、中身が specdojo-docs-site dev を呼んでいることを確かめる）。",
  "scaffold.next": "次の手順:",
  "scaffold.nextShared":
    '{base} の外の変更（設定・package.json・skill・権限設定）を確かめて main に入れる。最初の導入では、利用者が土台と一緒に main へ commit する（git add . ":(exclude){base}"）。運用中は、main から切ったブランチで commit し、利用者が main へ取り込む。',
  "scaffold.nextProject":
    "{base} の中のファイル（運用メモなど）は、{project} の統合ブランチに commit する。main には入れない。",
  "scaffold.nextCollect":
    "npx specdojo coordinator collect --project {project} で、管理するすべての project を読めることを確かめる。",
  "scaffold.nextLaunch": "npm run {script} で統括を起動する。",
  "scaffold.nextLaunchCodex":
    "npm run {script} で統括を起動する。Codex がこのフォルダを信頼するか聞いたら、信頼する。信頼しないと、close や push を拒む rule が読み込まれない。",
} as const;

export const ja = {
  "config.missing": "設定がありません: {path}。先に npx specdojo init を実行してください",
  "add.exists":
    "project {project} はすでに設定にあります。何も書いていません。用意を続けるときは npx specdojo project prepare --project {project} を実行してください",
  "add.aliasExists":
    "project の ID {project} は external_projects の別名と重なっています。何も書いていません。別の ID を選んでください",
  "add.repoFormat": "--repo の形が違います: {value}。<name>=<path> の形にしてください",
  "add.repoBranchFormat":
    "--repo-branch の形が違います: {value}。<name>=<branch> の形にしてください",
  "add.repoTwice": "{option} に同じリポジトリの名前があります: {name}",
  "add.repoBranchUnknown": "--repo-branch の {name} に当たる --repo がありません",
  "add.invalid": "設定に書けない値があります。何も書いていません:",
  "add.repoMissing": "変更対象のリポジトリ {name} がありません: {path}（{root}）",
  "add.repoNotGit":
    "変更対象のリポジトリ {name} の場所は Git のリポジトリの最上位ではありません: {path}（{root}）",
  "add.repoBranchMissing":
    "変更対象のリポジトリ {name} に、手元のブランチ {branch} がありません（{root}）。ブランチを作るか、別の統合先を渡してください",
  "add.repoNoBranch":
    "リポジトリ {name} の統合先は書いていません。実行のたびに、その時のブランチへ統合します。決めるときは、設定の repos にある {name} に integration_branch を書きます",
  "add.externalSameId":
    "警告: ID {project} は external_projects の {alias} の先（{path}）にもあります。commit の Refs: {project}:PJR-XXXX がどちらを指すか分からなくなります。続ける前に、別の ID を検討してください",
  "add.externalUnreadable":
    "external_projects の {alias} の先（{path}）は設定を読めないため、宣言した project_id だけと比べました",
  "add.planned": "[dry-run] project {project} を設定に足す予定です:",
  "add.next": "次の手順:",
  "add.nextCommit":
    "変更を確かめて main に入れる。最初の導入では、使う project をすべて足してから、利用者が土台と一緒に main へ commit する。運用中は、main から切ったブランチで commit し、利用者が main へ取り込む。",
  "add.nextPrepare":
    "main に入ったら npx specdojo project prepare --project {project} を実行し、統合ブランチ・作業ツリー・名簿・登録簿を用意する。",
  "prepare.unknownProject":
    "project {project} は設定にありません（{path}）。先に npx specdojo project add --project {project} --name <name> を実行してください",
  "prepare.notGit": "Git のリポジトリではありません: {path}",
  "prepare.noCommit":
    "commit がまだありません。統合ブランチを分ける元になる最初の commit を作ってから、もう一度実行してください",
  "prepare.startPointMissing": "--start-point の {ref} が見つかりません",
  "prepare.startWithoutProject":
    "{ref} の設定に project {project} がありません。何も作っていません。設定の変更を commit して {ref} へ取り込んでから、もう一度実行してください。設定を別のブランチに置く運用では --start-point <ref> で元を選びます",
  "prepare.branchWithoutProject":
    "統合ブランチ {branch} の設定に project {project} がありません。何も作っていません。設定のあるブランチ（main など）を {branch} へ取り込んでから、もう一度実行してください",
  "prepare.worktreeMissing":
    "{branch} の作業ツリーは {path} に登録されていますが、フォルダがありません。戻すか、git worktree prune で登録を消してから、もう一度実行してください",
  "prepare.pathTaken":
    "作業ツリーの置き場 {path} には、すでに別のものがあります。何も作っていません。--worktree-path <path> で別の場所を渡してください",
  "prepare.pathWithoutWorktree": "--worktree-path と --no-worktree は同時に使えません",
  "prepare.nicknameMissing":
    "人の名簿に書くニックネームが決まっていません。何も作っていません。--nickname <name> を渡してください",
  "prepare.nicknameDiffers":
    '--nickname "{nickname}" は、手元の設定に保存した "{saved}" と違います。何も作っていません。保存した名前と名簿が食い違うと、作業ツリーでコマンドが止まります。--nickname を外して名簿を作り、ほかの人は名簿に書き足してください',
  "prepare.nicknameNotSaved":
    '警告: ニックネーム "{nickname}" を手元の設定に保存できませんでした: {reason}',
  "prepare.branchExists": "統合ブランチ: すでにあります: {branch}",
  "prepare.branchCreated": "統合ブランチ: 作りました: {branch}（元: {start}）",
  "prepare.branchPlanned": "[dry-run] 統合ブランチを作る予定: {branch}（元: {start}）",
  "prepare.currentCommit": "今の commit",
  "prepare.worktreeExists": "作業ツリー: すでにあります: {path}",
  "prepare.worktreeCreated": "作業ツリー: 作りました: {path}",
  "prepare.worktreePlanned": "[dry-run] 作業ツリーを作る予定: {path}",
  "prepare.worktreeOmitted": "作業ツリー: 作りません（--no-worktree）",
  "prepare.files": "名簿と登録簿（{path}）:",
  "prepare.filesPending":
    "名簿と登録簿: {branch} がどの作業ツリーにも出ていないため、まだ作っていません",
  "prepare.pathUnset": "作りません（設定にありません）: projects.{project} の {key}",
  "prepare.next": "次の手順:",
  "prepare.nextSwitch":
    "git switch {branch} で切り替えてから、npx specdojo project prepare --project {project} --no-worktree をもう一度実行する。",
  "prepare.nextCommit": "{path} で次のファイルを確かめ、{branch} に commit する: {files}",
  "prepare.nextInstall": "{path} で {command} を実行し、依存を入れる。",
  "prepare.nextSync":
    "sync が有効です。利用者の承認を得て main と {branch} を {remote} へ送った後、{path} で npx specdojo register branch-push --project {project} を実行し、専用ブランチを作って送る。",
  "prepare.nextBrief": "{path} で npx specdojo orchestrator brief を実行し、残りの準備を確かめる。",
} as const;

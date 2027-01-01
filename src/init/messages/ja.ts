export const ja = {
  "prompt.language": "言語 / Language (ja / en) [{default}]: ",
  "prompt.invalidLanguage": "ja か en で答えてください: {answer}",
  "prompt.projectId": "project の ID [{default}]: ",
  "prompt.projectName": "project の名前 [{default}]: ",
  "prompt.register": "登録簿を作りますか？ [{default}]: ",
  "prompt.nickname": "あなたのニックネーム [{default}]: ",
  "prompt.displayName": "あなたの表示名 [{default}]: ",
  "prompt.providers": "オーケストレーターの provider ({providers}) [{default}]: ",
  "prompt.exec": "作業を agent に任せますか（exec）？ [{default}]: ",
  "prompt.devcontainer": "Dev Container を作りますか？ [{default}]: ",
  "prompt.devcontainerPreset":
    "Dev Container の preset (minimal, recommended, full) [recommended]: ",
  "prompt.tmux": "agent のセッションを tmux で保ちますか（{place}）？ [{default}]: ",
  "prompt.lefthook": "lefthook で Git の hook を作りますか？ [{default}]: ",
  "prompt.slidev": "kata 用に Slidev を設定しますか（非推奨）？ [{default}]: ",
  "prompt.yesNo": "yes/no で答えてください: {answer}",

  "error.unknownProvider": "知らない provider です: {names}。使えるもの: {available}",
  "error.selectProvider": "オーケストレーターの provider を 1 つ以上選んでください",
  "error.devcontainerPreset":
    "知らない Dev Container の preset です: {value}。minimal・recommended・full・none のどれかにしてください",
  "error.projectId": "project の ID の形が違います: {value}。prj-0001 の形にしてください",
  "error.projectName": "project の名前が空です",
  "error.nickname":
    "ニックネームに使えない文字があります: {value}。英小文字・数字・_・- だけを使い、英小文字か数字で始めてください",
  "error.displayName": "表示名が空です",
  "error.execProvider": "--exec には --provider が 1 つ以上要ります",

  "config.unreadable":
    "{path} を設定として読めないため、何も書かずに止めました。JSON と projects を直すか、作り直すときはファイルを移してから、もう一度実行してください。",
  "config.unknownProject":
    "project {project} は {path} にないため、何も書かずに止めました。設定にある project: {known}。--project にそのどれかを指定するか、設定の projects に {project} を足してから、もう一度実行してください。",
  "config.catalogPathMissing":
    "project {project} に catalog_path が無いため、何も書かずに止めました。{path} の projects.{project} に catalog_path（例: 010-deliverables-catalog）を足してから、もう一度実行してください。",
  "config.pathMissing": "変更していません（設定にありません）: projects.{project} の {key}",
  "nickname.notInRoster":
    '警告: 保存済みのニックネーム "{nickname}" が人の名簿にありません（名簿: {known}）。このままでは以後のコマンドが止まります。`npx specdojo config set-user --nickname <name>` で名簿の名前を選ぶか、{path} に "{nickname}" を足してください。',
  "nickname.notSaved":
    '警告: ニックネーム "{nickname}" を手元の設定に保存できませんでした: {reason}。`npx specdojo config set-user --nickname <name>` で名簿の名前を保存してください。',

  "screen.default": "既定値を使います: {label}",
  "validation.included": "親の検証に含めました: {id}（npm run {script}）",
  "validation.scriptMissing":
    '親の検証に含めていません: {id}（package.json に script "{script}" がありません）',
  "validation.unsupported": "親の検証に含めていません: {id}（specdojo init が扱わない ID です）",
  "validation.omitted":
    "pipeline.parent_validations を省きました: package.json に使える npm script がありません。script を足した後に npx specdojo config scaffold --parent-validations で反映できます。",

  "execSettings.added": "（足した場所: {places}）",
  "execSettings.routingKept":
    "すでにある割り当ては変えていません。この provider に仕事を任せる難しさは、{path} の routing で選んでください。",
  "execSettings.agentsMissing":
    "{provider} は、名簿 {roster} に通常の agent の定義（{missing}）がないため、難しさごとの割り当て（{defaults} の routing）から外しました。",
  "execSettings.agentsMissingKept":
    "{provider} は、名簿 {roster} に通常の agent の定義（{missing}）がないため、難しさごとの割り当て（{defaults} の routing）に足していません。すでにある割り当ては変えていません。",
  "execSettings.agentsMissingFix":
    "{provider} に仕事を任せるには、{roster} に足りない定義を足し、その agent を {defaults} の routing に書いてください。別の provider を使うなら、npx specdojo config scaffold --provider <name> で足し、その agent を routing に書いてください。",
  "execSettings.execStepOmitted":
    "最初に選んだ {provider} の定義が足りないため、次の手順に agent で実行する案内は出しません。",
  "execSettings.cannotEdit":
    "{path} を、コメントと書き方を残したまま変えられないため、名簿と起動の設定には何も書かずに止めました: {reason}。次を手で足してください。\n{snippet}",
  "execSettings.defaultsMissing":
    "{path} がありません。先に npx specdojo init --exec --provider <name> で作ってください。",

  "lockfile.updating": "package.json に足した依存を {path} にも足します（{command}）...",
  "lockfile.updated": "更新しました: {path}（{count} 件を追加。既存の項目の版は変えていません）",
  "lockfile.kept":
    "警告: {path} は元のまま残しました: {reason}。package.json と合わないため、このままでは npm ci が失敗します。Dev Container を作る前に、ホストで npm install を実行してください。",
  "lockfile.oldFormat": "旧形式（lockfileVersion 1）のため、更新すると全体が書き直されます",
  "lockfile.wouldChange": "更新すると既存の {count} 件が変わります（{entries}）",
  "lockfile.notAdded": "npm が次の依存を足しませんでした: {names}",

  "next.lockfile":
    "ホストで npm install を実行し、package-lock.json を package.json に合わせる（Dev Container を作る前に行う。合わないままでは、コンテナの中の npm ci が失敗する）。",
  "next.bootstrap":
    "次の手順:\n  1. まだ commit せずに {command} を実行する。\n  2. オーケストレーターが orchestrator brief の段階 0 から設定を始める（project の ID と名前。ほかの設定は必要になったとき）。\n  3. オーケストレーターの案内で、project の設定と specdojo init が作ったファイルを確かめ、まとめて main に commit する。",
  "next.title": "次の手順:",
  "next.orchestrator": "{command} を実行し、最初の項目を起票する。",
  "next.firstItem": "最初の項目を起票する。",
  "next.exec":
    "オーケストレーターを使わずに項目を実行するとき: npx specdojo exec run --register <id> --executor-by {executor} --reporter-by {reporter}",
  "next.commit": "specdojo init が作ったファイルを確かめて commit する。",
  "next.commitShared":
    '共有の設定と土台を確かめて commit する（{base} の中の文書は main に入れない）: git add . ":(exclude){base}" && git commit -m "chore: initialize SpecDojo project"',
  "next.commitProject": "{base} の中の文書を {branch} に commit する。",
  "next.branch":
    "統合ブランチ {branch} を作って切り替える: {command}（オーケストレーターとの対話でも作れる）。",
  "next.catalog":
    "成果物を作る段になったら、.specdojo/specdojo.config.json に catalog_path を設定し、npx specdojo catalog scaffold を実行する（{url} を参照）。",
  "next.environment": "環境:",

  "environment.doctor": "必要な道具を確かめる: npx specdojo doctor{flags}",
  "environment.devcontainer":
    "リポジトリを Dev Container で開く（VS Code の「Dev Containers: Reopen in Container」か、devcontainer up --workspace-folder .）。",
  "environment.remoteHost":
    "常時稼働のホストでセッションを保つときは、.devcontainer/remote-host/specdojo-tmux.sh.sample をホストの ~/bin/specdojo-tmux.sh へ写す（中で {script} を呼ぶ。{url} を参照）。",
  "environment.wsl":
    "WSL では、速さとファイルの権限のため、リポジトリを /mnt/c ではなく Linux 側のホームの下に置く。",
  "environment.localTmux":
    "{os} で tmux のセッションを始めるか、続きに入る: bash {script}（抜けるときは Ctrl-b d）。",
  "environment.thisMachine": "このマシン",

  "members.title": "メンバー定義: {project}",
  "roles.title": "ロール定義: {project}",

  "catalog.title": "{project} 成果物カタログ",
  "catalog.group": "成果物",
  "catalog.overview": "{name}の成果物を管理する。",
} as const;

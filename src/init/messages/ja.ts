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
  "prompt.slidev": "kata 用に Slidev を設定しますか？ [{default}]: ",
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
    "pipeline.parent_validations を省きました: package.json に使える npm script がありません。",

  "next.bootstrap":
    "次の手順:\n  1. specdojo init が作ったファイルを確かめて commit する。\n  2. {command} を実行する。\n  3.オーケストレーターが orchestrator brief の段階 0 から設定を始める（project の ID と名前。ほかの設定は必要になったとき）。",
  "next.title": "次の手順:",
  "next.orchestrator": "{command} を実行し、最初の項目を起票する。",
  "next.firstItem": "最初の項目を起票する。",
  "next.exec":
    "オーケストレーターを使わずに項目を実行するとき: npx specdojo exec run --register <id> --executor-by {executor} --reporter-by {reporter}",
  "next.commit": "specdojo init が作ったファイルを確かめて commit する。",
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

  "members.title": "{project} メンバー名簿",

  "catalog.title": "{project} 成果物カタログ",
  "catalog.group": "成果物",
  "catalog.overview": "{name}の成果物を管理する。",
} as const;

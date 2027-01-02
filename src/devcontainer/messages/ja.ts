export const ja = {
  "sshConfig.title": "接続元端末の ~/.ssh/config 用設定サンプル",
  "sshConfig.placeholders":
    "<host> や <user> などのプレースホルダーは実際の接続先環境に合わせて変更してください。",
  "sshConfig.host": "常時稼働ホストへの通常接続用",
  "sshConfig.tmux": "devcontainer 内の tmux セッションへ直接入る接続用",
  "sshConfig.path":
    "RemoteCommand は非対話シェルで動くため、接続先端末の ~/.zshrc などの PATH 設定は読み込まれません。",
  "sshConfig.dockerOnly":
    "通常の接続（コンテナ稼働中または停止中）では Node.js は不要です（docker のみ使用）。",
  "sshConfig.cliStart": "コンテナ未作成時のみ Dev Container CLI が自動起動されます。",
  "sshConfig.checkCli":
    "接続元から「ssh <host> 'command -v devcontainer'」を実行して Dev Container CLI が見つかるか確認できます。",
  "sshConfig.cliMissing":
    "見つからない場合は、ホストの環境変数 SPECDOJO_NODE_BIN を設定するか、ログインシェルの PATH を確認してください。",
  "sshConfig.addForward":
    "devcontainer.json の公開ポート（appPort / forwardPorts）に合わせて LocalForward を追加してください。",
  "sshConfig.docsPortOpen":
    "文書サイトのホスト側の番号は、コンテナを作るときに決まります。起動スクリプトが表示する LocalForward の行をここに足してください。",
  "sshConfig.forwardExample": "例: LocalForward 5173 127.0.0.1:5173",

  "warning.configUnreadable":
    "警告: {path} から worktree_base を読めませんでした（{reason}）。{fallback} を使います。",
  "warning.worktreeOutside":
    "警告: worktree_base の {base} は、{root} にマウントする親ディレクトリの下にありません。exec の worktree は named volume に置きません。",
  "warning.extensionsUnmergeable":
    '警告: {path} を、"recommendations" に配列を持つ JSON として読めないため、書き換えずに残しました。次の推奨の拡張を手で足してください:{extensions}',
  "warning.unknownEditor": '警告: 知らない editor です: "{name}"',
  "warning.unknownProvider": '警告: Dev Container に組み込む設定が無い provider です: "{name}"',
  "hostPort.specified": "文書サイトのホスト側のポート: {port}（指定した番号）",
  "hostPort.specifiedInUse":
    "警告: 文書サイトのホスト側のポートに指定した {port} は使われています。そのままでは起動に失敗するため、`devcontainer scaffold --force` に別の `--host-port` を指定して作り直してください（最初に指定した --preset などのオプションも付けます）。",
  "hostPort.existing":
    "文書サイトのホスト側のポート: {port}（今の devcontainer.json の固定の番号を保つ）。コンテナを作るときに空いている番号を選ぶ形にするには、`appPort` の値を `{entry}` に書き換えます。",
  "hostPort.open":
    "文書サイトのホスト側のポート: コンテナを作るときに決まります。ホストの起動スクリプト（`.specdojo/host/devcontainer-tmux.sh`。無ければ `devcontainer host-script` で作ります）は、5173 から空いている番号を選び、URL を表示します。VS Code や `devcontainer up` で直接作るときは、環境変数 SPECDOJO_DOCS_PORT の番号（無ければ 5173）です。",

  nextSteps:
    "次の手順:\n  1. 作ったファイルを commit する。\n  2. このディレクトリを Dev Container で開く（VS Code か、対応するエディタ）。\n  3. 離れたホストを使う場合: .devcontainer/remote-host/specdojo-tmux.sh.sample をホスト（例: ~/bin/）へ写し、ssh-config.sample を手元の ~/.ssh/config に足す。",
} as const;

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
  "sshConfig.forwardExample": "例: LocalForward 5173 127.0.0.1:5173",

  "warning.configUnreadable":
    "警告: {path} から worktree_base を読めませんでした（{reason}）。{fallback} を使います。",
  "warning.worktreeOutside":
    "警告: worktree_base の {base} は、{root} にマウントする親ディレクトリの下にありません。exec の worktree は named volume に置きません。",
  "warning.extensionsUnmergeable":
    '警告: {path} を、"recommendations" に配列を持つ JSON として読めないため、書き換えずに残しました。次の推奨の拡張を手で足してください:{extensions}',
  "warning.unknownEditor": '警告: 知らない editor です: "{name}"',
  "warning.unknownProvider": '警告: Dev Container に組み込む設定が無い provider です: "{name}"',
  nextSteps:
    "次の手順:\n  1. 作ったファイルを commit する。\n  2. このディレクトリを Dev Container で開く（VS Code か、対応するエディタ）。\n  3. 離れたホストを使う場合: .devcontainer/remote-host/specdojo-tmux.sh.sample をホスト（例: ~/bin/）へ写し、ssh-config.sample を手元の ~/.ssh/config に足す。",
} as const;

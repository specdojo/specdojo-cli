orchestrator attach の codex の画面の録り（codex-cli 0.177.4）

Codex CLI 0.177.4 を node-pty（120 桁・40 行、TERM=xterm-256color）で起動し、出力をそのまま録ったもの（2026-12-15、オーケストレーターが録った。PJR-S7N9 の 3 段目の材料）。

| ファイル             | 画面                                                                           | 見分けるべき状態 |
| idle.txt             | 入力欄が空の待ち受け（罫線に挟まれた `›` と例文、下に `? for shortcuts`）       | 待ち受け         |
| typed.txt            | 入力欄に文字を打った後、Enter の前                                              | 入力中           |
| busy.txt             | 依頼を送った直後（`Working (0s • esc to interrupt)`、下の行は `? for shortcuts`） | 処理中           |
| busy-streaming.txt   | 応答を書いている途中（下の行に `esc to interrupt`）                              | 処理中           |
| done.txt             | 応答が終わった後の待ち受け                                                      | 待ち受け         |

承認の確認（コマンドの実行の可否）の画面は録っていない。

orchestrator attach の claude の画面の録り（2.1.341）

`orchestrator attach` の待ち受けの見分け（`src/orchestrator/attach-idle.ts`）を確かめるため、Claude Code 2.1.341 を `node-pty`（120 桁・40 行、`TERM=xterm-256color`）で起動し、出力をそのまま録ったもの（PJR-481X の 2 回目、2026-12-15、オーケストレーターが録った）。

| ファイル             | 画面                                                                                                | 見分けるべき状態 |
| -------------------- | --------------------------------------------------------------------------------------------------- | ---------------- |
| `trust-dialog.txt`   | 信頼していないフォルダで起動したときの信頼の確認（`❯ No, exit`・`enter to confirm · esc to cancel`） | 承認の確認       |
| `idle-in-tmux.txt`   | tmux の中で起動した待ち受け。tmux のパススルー（`ESC P tmux; … ESC \`）を含む                        | 待ち受け         |
| `idle.txt`           | 入力欄が空の待ち受け（`❯` と薄い字の例文、下に `shift+tab to cycle`）                                | 待ち受け         |
| `typed.txt`          | 入力欄に文字を打った後、Enter の前（画面だけでは空の例文と見分けにくい）                              | 入力中           |
| `busy.txt`           | 依頼を送った直後の処理中（`esc to interrupt`）                                                       | 処理中           |
| `busy-streaming.txt` | 応答を書いている途中（`esc to interrupt`）                                                           | 処理中           |
| `done.txt`           | 応答が終わった後の待ち受け                                                                           | 待ち受け         |

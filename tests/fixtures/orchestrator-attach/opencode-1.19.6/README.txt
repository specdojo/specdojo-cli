orchestrator attach の opencode の画面の録り（opencode 1.19.6）

opencode 1.19.6 を node-pty（120 桁・40 行、TERM=xterm-256color）で起動し、出力をそのまま録ったもの（2026-12-15、オーケストレーターが録った。PJR-S7N9 の 3 段目の材料）。

| ファイル           | 画面                                                                                 | 見分けるべき状態 |
| idle.txt           | 入力欄が空の待ち受け（`┃` の枠の `Ask anything…`、下に `tab agents  ctrl+p commands`） | 待ち受け         |
| typed.txt          | 入力欄に文字を打った後、Enter の前                                                    | 入力中           |
| busy.txt           | 依頼を送った直後（下の行に `esc interrupt`。「to」は無い）                             | 処理中           |
| busy-streaming.txt | 処理の途中                                                                            | 処理中           |

応答が終わった後の待ち受けは、手元のモデルが応答を返さず録れなかった（3 分待っても処理中のまま）。opencode は変わった升だけを書き直す描き方のため、処理中の表示が消えたことを出力の末尾だけで見分けられるかは確かめていない。

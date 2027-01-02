// `orchestrator attach` の伝言の受信箱を確かめる子プロセス（PJR-K1J6）。登録簿の確認が長くかかっても遅れず、
// ファイルの遅い置き場でも画面の中継を止めないよう、どちらとも別に動かす。引数は受信箱と自分のラベル。
// 読むだけで、既読の印も、受信箱を見た時刻も残さない。
import { messageSnapshot, type MessageSnapshot } from "./attach-messages.js";
import type { WatchReply } from "./attach-watch.js";
import { readInbox } from "./message-inbox.js";

function check(): WatchReply<MessageSnapshot> {
  try {
    const [inbox, label] = process.argv.slice(2);
    return { result: messageSnapshot(readInbox(inbox), label, new Date()) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

// 端末からのシグナルで確認だけが止まらないようにする。終わりは親が決める。
for (const signal of ["SIGINT", "SIGQUIT"] as const) process.on(signal, () => undefined);
process.on("disconnect", () => process.exit());
process.on("message", () => {
  process.send?.(check(), undefined, undefined, () => undefined);
});

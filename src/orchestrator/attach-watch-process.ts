// `orchestrator attach` の監視の子プロセス（PJR-WWVV）。`attach-watch.ts` が `fork` で起動し、知らせを
// 受けるたびに register を 1 回確認して結果を返す。引数は、通知する範囲（`requests`・`all`）と project。
import { createRegisterChangesMonitor, parseNotifyMode, type AttachMonitor } from "./attach.js";
import type { WatchReply } from "./attach-watch.js";
import { createAttachVersionProbe } from "./attach-version.js";

const versionUpdate = createAttachVersionProbe();
let monitor: AttachMonitor | undefined;

async function check(): Promise<WatchReply> {
  try {
    const update = versionUpdate();
    if (update) return { update };
    monitor ??= createRegisterChangesMonitor(
      process.argv[3],
      parseNotifyMode(process.argv[2] ?? ""),
    );
    return { result: await monitor.check() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

// 端末からのシグナルで監視だけが止まらないようにする。終わりは親が決める。
for (const signal of ["SIGINT", "SIGQUIT"] as const) process.on(signal, () => undefined);
// 親が先に終わったら残らない。
process.on("disconnect", () => process.exit());
process.on("message", () => {
  void check().then((reply) => process.send?.(reply, undefined, undefined, () => undefined));
});

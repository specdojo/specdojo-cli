// `orchestrator attach` の監視を動かす子プロセスの、親の側（PJR-WWVV）。register の確認は同期の処理で、
// 登録簿が大きいと数十秒かかることがあるため、文字と画面の中継と同じプロセスでは行わない。子プロセスは
// 最初の確認で起動し、版の更新時だけ差し替える。子の側は `attach-watch-process.ts`。
import { fork, type ChildProcess } from "node:child_process";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import type { RegisterChangesResult } from "../register/changes.js";
import type { RegisterRequestsResult } from "../register/requests.js";

import type { AttachVersionUpdate } from "./attach-version.js";

/** 1 回の確認の結果。`--notify requests` では依頼だけ、`all` ではすべての変化。 */
export type AttachWatchResult = (RegisterChangesResult | RegisterRequestsResult) & {
  versionUpdate?: AttachVersionUpdate;
};

/** 子プロセスが 1 回の確認ごとに返すもの。 */
export type WatchReply =
  { result: AttachWatchResult } | { error: string } | { update: AttachVersionUpdate };

export interface WatchProcess {
  /** 1 回確認する。前の確認が終わる前に呼ばない。起動できない・途中で終わったときは reject する。 */
  check(): Promise<AttachWatchResult>;
  /** 確認の途中でもすぐに子プロセスを終わらせる。途中の確認は決着しないまま捨てる。 */
  close(): void;
}

/** ビルドした `.js` と、`tsx` で動かす `.ts` のどちらでも、自分と同じ拡張子の子を起動する。 */
function watchProcessPath(): string {
  const extension = extname(fileURLToPath(import.meta.url));
  return fileURLToPath(new URL(`./attach-watch-process${extension}`, import.meta.url));
}

export function createWatchProcess(options: {
  args: string[];
  /** 子のファイルと Node.js の引数。テストで差し替える。 */
  modulePath?: string;
  execArgv?: string[];
}): WatchProcess {
  let child: ChildProcess | undefined;
  let closed = false;
  let modulePath = options.modulePath ?? watchProcessPath();
  let update: AttachVersionUpdate | undefined;
  let pending:
    { resolve: (result: AttachWatchResult) => void; reject: (error: Error) => void } | undefined;

  const fail = (message: string): void => {
    pending?.reject(new Error(message));
    pending = undefined;
  };
  const start = (): ChildProcess => {
    // TUI の画面を崩さないよう、子の標準出力と標準エラー出力は捨てる。誤りは IPC で受け取る。
    const started = fork(modulePath, options.args, {
      ...(options.execArgv ? { execArgv: options.execArgv } : {}),
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    started.on("message", (message) => {
      if (closed || child !== started) return;
      const reply = message as WatchReply;
      if ("update" in reply) {
        update = { ...reply.update, before: update?.before ?? reply.update.before };
        modulePath = update.modulePath;
        child = undefined;
        started.kill("SIGKILL");
        if (started.connected) started.disconnect();
        started.unref();
        try {
          child = start();
          sendCheck();
        } catch (error) {
          fail(
            `could not restart the watch process: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        return;
      }
      if ("error" in reply) {
        fail(reply.error);
        return;
      }
      pending?.resolve(update ? { ...reply.result, versionUpdate: update } : reply.result);
      update = undefined;
      pending = undefined;
    });
    started.on("error", (error) => {
      if (child === started) fail(`could not run the watch process: ${error.message}`);
    });
    started.on("exit", (code, signal) => {
      if (child === started) fail(`the watch process exited (${signal ?? `code ${code}`})`);
    });
    return started;
  };

  const sendCheck = (): void => {
    const current = child;
    current?.send("check", (error) => {
      if (error && current === child) fail(`could not reach the watch process: ${error.message}`);
    });
  };

  return {
    check: () =>
      new Promise((resolve, reject) => {
        if (closed) {
          reject(new Error("the watch process is closed"));
          return;
        }
        pending = { resolve, reject };
        child ??= start();
        sendCheck();
      }),
    close: () => {
      closed = true;
      pending = undefined;
      if (!child) return;
      // 子は同期の処理の途中ではシグナルのハンドラーを動かせないため、SIGKILL で終わらせる。
      child.kill("SIGKILL");
      if (child.connected) child.disconnect();
      child.unref();
    },
  };
}

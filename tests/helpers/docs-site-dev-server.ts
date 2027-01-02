import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { vi } from "vitest";

export const DOCS_SITE_BIN = resolve(
  import.meta.dirname,
  "../../packages/docs-site/bin/specdojo-docs-site.js",
);

/** kata の複製と図の生成を起こさないよう、workspace 自身を package ルートに見せる。 */
export function docsSiteEnv(workspace: string): NodeJS.ProcessEnv {
  const { SPECDOJO_PROJECT: _project, SPECDOJO_LOCAL_CONFIG: _local, ...rest } = process.env;
  return { ...rest, SPECDOJO_PACKAGE_ROOT: workspace };
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });
}

export type DocsSiteDevServer = {
  port: number;
  log: () => string;
  /** サーバーが返す生の応答（先頭に HTTP の状態）。パスは "/" で始める。 */
  fetchText: (path: string) => Promise<string>;
  /** ページを描画した結果のモジュール。page は "projects/..." のように docs/ja からの相対。 */
  fetchPage: (page: string) => Promise<string>;
  stop: () => Promise<void>;
};

/** 実物の `specdojo-docs-site dev` を起動し、readyPage を返せるまで待つ。 */
export async function startDocsSiteDev(
  workspace: string,
  readyPage: string,
): Promise<DocsSiteDevServer> {
  const port = await freePort();
  let log = "";
  // localhost の向き先（IPv4・IPv6）は環境で変わるため、待ち受ける番地を決める。
  const address = ["--port", String(port), "--host", "127.0.0.1"];
  const child = spawn(process.execPath, [DOCS_SITE_BIN, "dev", workspace, ...address], {
    cwd: workspace,
    env: docsSiteEnv(workspace),
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => (log += String(chunk)));
  }
  const fetchText = async (path: string): Promise<string> => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    return `${response.status} ${await response.text()}`;
  };
  const server: DocsSiteDevServer = {
    port,
    log: () => log,
    fetchText,
    fetchPage: (page) => fetchText(`/docs/ja/${page}?import`),
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = new Promise((done) => child.once("exit", done));
      // bin は VitePress を子として起動するため、まとめて止める。
      process.kill(-child.pid!, "SIGTERM");
      await exited;
    },
  };
  try {
    await vi.waitFor(
      async () => {
        const page = await server.fetchPage(readyPage);
        if (!page.startsWith("200")) throw new Error(`dev is not ready: ${page}\n${log}`);
      },
      { timeout: 60_000, interval: 500 },
    );
  } catch (error) {
    await server.stop();
    throw error;
  }
  return server;
}

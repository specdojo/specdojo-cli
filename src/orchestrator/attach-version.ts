// 監視の子だけで呼ぶ。require のキャッシュを使わず、現在のパッケージとビルドを毎回確認する。
import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type AttachVersion = { version: string; fingerprint: string; modulePath: string };
export type AttachVersionUpdate = {
  before: string;
  after: string;
  modulePath: string;
  fingerprint: string;
};

export function readAttachVersion(packagePath: string, extension = ".js"): AttachVersion {
  const path = realpathSync(packagePath);
  const pkg = JSON.parse(readFileSync(path, "utf8")) as { version: string };
  const root = dirname(path);
  const modulePath = join(
    root,
    extension === ".ts" ? "src" : "dist",
    "orchestrator",
    `attach-watch-process${extension}`,
  );
  // エントリと監視のビルド時刻を含め、同じ版番号での作り直しも拾う。
  const stamps = [
    modulePath,
    join(root, extension === ".ts" ? "src/specdojo.ts" : "dist/specdojo.js"),
  ].map((file) => {
    const stat = statSync(file);
    return `${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`;
  });
  return {
    version: pkg.version,
    modulePath,
    fingerprint: JSON.stringify([path, pkg.version, ...stamps]),
  };
}

export function createAttachVersionProbe(
  options: {
    packagePath?: string;
    extension?: string;
  } = {},
): () => AttachVersionUpdate | undefined {
  const ownPackage =
    options.packagePath ?? fileURLToPath(new URL("../../package.json", import.meta.url));
  const extension = options.extension ?? extname(fileURLToPath(import.meta.url));
  let baseline = readAttachVersion(ownPackage, extension);
  return () => {
    try {
      // 起動元の同じパッケージだけを読む。cwd の依存や PATH の別 install は対象外。
      const current = readAttachVersion(ownPackage, extension);
      if (current.fingerprint === baseline.fingerprint) return undefined;
      const update = {
        before: baseline.version,
        after: current.version,
        modulePath: current.modulePath,
        fingerprint: current.fingerprint,
      };
      // 子の差し替えを待つ間にも、同じビルドを繰り返し返さない。
      baseline = current;
      return update;
    } catch {
      // install/build の途中では、完成するまで古い監視を続ける。
      return undefined;
    }
  };
}

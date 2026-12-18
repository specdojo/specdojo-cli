// 監視の子だけで呼ぶ。require のキャッシュを使わず、現在のパッケージとビルドを毎回確認する。
import { readFileSync, realpathSync, statSync } from "node:fs";
import { delimiter, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type AttachVersion = { version: string; fingerprint: string; modulePath: string };
export type AttachVersionUpdate = { before: string; after: string; modulePath: string };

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

/** Node の module キャッシュを経由せず、ローカル依存、PATH の順で実体を探す。 */
export function resolveAttachPackage(
  cwd = process.cwd(),
  path = process.env.PATH ?? "",
): string | undefined {
  for (let directory = cwd; ; directory = dirname(directory)) {
    const candidate = join(directory, "node_modules/specdojo/package.json");
    try {
      return realpathSync(candidate);
    } catch {
      /* 次の階層へ */
    }
    if (dirname(directory) === directory) break;
  }
  for (const directory of path.split(delimiter)) {
    try {
      const binary = realpathSync(join(directory, "specdojo"));
      const candidate = join(dirname(binary), "../package.json");
      if (JSON.parse(readFileSync(candidate, "utf8")).name === "specdojo") return candidate;
    } catch {
      /* 次の PATH へ */
    }
  }
  return undefined;
}

export function createAttachVersionProbe(
  options: {
    packagePath?: string;
    extension?: string;
    resolvePackage?: () => string | undefined;
  } = {},
): () => AttachVersionUpdate | undefined {
  const ownPackage =
    options.packagePath ?? fileURLToPath(new URL("../../package.json", import.meta.url));
  const extension = options.extension ?? extname(fileURLToPath(import.meta.url));
  const baseline = readAttachVersion(ownPackage, extension);
  return () => {
    try {
      const packagePath = options.resolvePackage
        ? options.resolvePackage()
        : extension === ".ts"
          ? ownPackage
          : resolveAttachPackage();
      const current = readAttachVersion(packagePath ?? ownPackage, extension);
      return current.fingerprint === baseline.fingerprint
        ? undefined
        : {
            before: baseline.version,
            after: current.version,
            modulePath: current.modulePath,
          };
    } catch {
      // install/build の途中では、完成するまで古い監視を続ける。
      return undefined;
    }
  };
}

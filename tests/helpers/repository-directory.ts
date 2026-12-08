import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";

// リポジトリの中に置く必要がある一時のディレクトリを作る（.remarkignore の照合など）。
// 後片付けでは、作る前に無かったいちばん上のディレクトリごと消し、空のディレクトリを残さない。
// 既にあったディレクトリは消さないため、その中に置いたファイルは呼び出し側で消す。
export function createRepositoryDirectory(path: string): { remove: () => void } {
  const absolute = resolve(path);
  let topmostCreated: string | undefined;
  for (let current = absolute; !existsSync(current); current = dirname(current)) {
    topmostCreated = current;
  }
  mkdirSync(absolute, { recursive: true });
  return {
    remove: () => {
      if (topmostCreated) rmSync(topmostCreated, { recursive: true, force: true });
    },
  };
}

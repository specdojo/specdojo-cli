// dry-run の間だけ、登録簿の読み取りを Git のスナップショットへ向ける。
// パスは元のままなので、表示・参照の探索・agent の読み取り制限も同じパスを使う。
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

type Entry = { name: string; isFile: () => boolean; isDirectory: () => boolean };
type Snapshot = { root: string; files: ReadonlyMap<string, string> };
const snapshot = new AsyncLocalStorage<Snapshot>();

export function withRegisterFiles<T>(
  root: string,
  files: ReadonlyMap<string, string>,
  operation: () => T,
): T {
  return snapshot.run({ root: resolve(root), files }, operation);
}

function snapshotPath(path: string): string | undefined {
  const current = snapshot.getStore();
  if (!current) return undefined;
  const local = relative(current.root, resolve(path));
  return local === ".." || local.startsWith(`..${sep}`) || isAbsolute(local)
    ? undefined
    : local.split(sep).join("/");
}

export function readRegisterFile(path: string, encoding: "utf8"): string {
  const local = snapshotPath(path);
  if (local === undefined) return readFileSync(path, encoding);
  const content = snapshot.getStore()!.files.get(local);
  if (content === undefined) {
    throw new Error(`Register file not found in the dry-run snapshot: ${path}`);
  }
  return content;
}

export function registerFileExists(path: string): boolean {
  const local = snapshotPath(path);
  if (local === undefined) {
    const current = snapshot.getStore();
    return !!current?.root.startsWith(`${resolve(path)}${sep}`) || existsSync(path);
  }
  const files = snapshot.getStore()!.files;
  return (
    local === "" ||
    files.has(local) ||
    [...files.keys()].some((file) => file.startsWith(`${local}/`))
  );
}

export function readRegisterDirectory(path: string, options: { withFileTypes: true }): Entry[] {
  const local = snapshotPath(path);
  const current = snapshot.getStore();
  if (local === undefined) {
    const entries: Entry[] = existsSync(path) ? readdirSync(path, options) : [];
    // 登録簿が作業ツリーにまだ無くても、参照文書の探索でその親から辿れるようにする。
    if (current?.root.startsWith(`${resolve(path)}${sep}`)) {
      const name = relative(resolve(path), current.root).split(sep)[0]!;
      if (!entries.some((entry) => entry.name === name)) {
        entries.push({ name, isFile: () => false, isDirectory: () => true });
      }
    }
    return entries;
  }
  const prefix = local ? `${local}/` : "";
  const children = new Map<string, boolean>();
  for (const file of current!.files.keys()) {
    if (!file.startsWith(prefix)) continue;
    const rest = file.slice(prefix.length);
    const [name] = rest.split("/");
    children.set(name!, rest.includes("/"));
  }
  return [...children].map(([name, directory]) => ({
    name,
    isFile: () => !directory,
    isDirectory: () => directory,
  }));
}

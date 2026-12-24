import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomHex } from "./random.js";
import { load } from "./yaml.js";

export function ensureDir(path: string): void {
  if (!existsSync(path)) mkdirSync(path, { recursive: true });
}

export type ListFilesOptions = {
  /** true を返したパス（ファイル・ディレクトリ）は辿らず一覧にも含めない。 */
  exclude?: (fullPath: string) => boolean;
};

export function listFilesRecursive(dir: string, options: ListFilesOptions = {}): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (options.exclude?.(full)) continue;
    let st;
    try {
      st = statSync(full);
    } catch (error) {
      // 一覧の途中で消えた項目（ロックファイルなど）は飛ばす。
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    if (st.isDirectory()) out.push(...listFilesRecursive(full, options));
    else if (st.isFile()) out.push(full);
  }
  return out;
}

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function writeJson(path: string, data: unknown): void {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", "utf8");
}

/** Replaces the file in one step, so that a concurrent reader never sees a partly written file. */
export function writeJsonAtomic(path: string, data: unknown): void {
  const temporary = `${path}.${process.pid}-${randomHex(4)}.tmp`;
  try {
    writeJson(temporary, data);
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

export function readYaml(path: string): unknown {
  return load(readFileSync(path, "utf8"));
}
